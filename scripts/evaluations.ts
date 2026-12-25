/**
 * Crawls Chalmers' public course survey reports into `data/evaluations.json`.
 * Reports render sequentially in one session because the site keys charts by render time; charts download in parallel.
 */
import { z } from "zod";
import { EVALUATION_YEARS, missingQuestions, QUESTIONS, type EvaluationFile, type Question } from "../src/domain/evaluation.ts";
import {
  CHART_WIDTH,
  parseAnswerChart,
  parseReport,
  parseSearchForm,
  parseSurveyRows,
  parseTitle,
  type Category,
} from "./evaluation-pages.ts";
import { HEADERS as BASE_HEADERS, retry, TIMEOUT_MS } from "./http.ts";
import { writeJsonLines } from "./io.ts";

const REPORT_IDS = [4257, 4248];
const PROGRAMMES_PER_SEARCH = 5;
const CHART_CONCURRENCY = 6;
const PIPELINE_DEPTH = 3;
const HEADERS = { ...BASE_HEADERS, "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.8" };
const MAX_SKIPPED_SHARE = 0.02;
const MAX_MISSING_QUESTION_SHARE = 0.1;

export type Round = EvaluationFile["rounds"][number];

/** Cookie-jar session; the survey site checks cookies via redirects and binds tokens to the session. */
function createSession(baseUrl: string) {
  const cookies = new Map<string, string>();
  return async (url: string, form?: Record<string, string>) => {
    let target = new URL(url, baseUrl);
    let body = form && new URLSearchParams(form);
    for (let redirect = 0; redirect < 10; redirect++) {
      const response = await fetch(target, {
        method: body ? "POST" : "GET",
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { ...HEADERS, Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; ") },
      });
      for (const cookie of response.headers.getSetCookie()) {
        const [pair = ""] = cookie.split(";");
        const eq = pair.indexOf("=");
        cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
      const location = response.headers.get("location");
      if (!location) {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${target.href}`);
        return response.text();
      }
      target = new URL(location, target);
      body = undefined;
    }
    throw new Error(`Too many redirects for ${url}`);
  };
}

async function openReport(baseUrl: string, reportId: number) {
  const text = createSession(baseUrl);
  await text("/SR/");
  const form = parseSearchForm(await text(`/sr/ar/${reportId}/sv`));
  return {
    programmes: form.programmes.options,
    years: form.years.options,
    search: async (programmes: readonly Category[], years: readonly Category[]) =>
      parseSurveyRows(
        await text(`/sr/ar/${reportId}/sv`, {
          hfSelection: "1",
          SessionKey: form.sessionKey,
          [form.programmes.name]: programmes.map((p) => p.id).join(","),
          [form.years.name]: years.map((y) => y.id).join(","),
        }),
      ),
    report: async (surveyId: number) => {
      const tokenJson = await text("/SR/plugin/Json/advreport", {
        action: "getarreporttoken",
        reportId: String(reportId),
        token: `${surveyId}|-`,
        SessionKey: form.sessionKey,
      });
      const { id, token } = z.object({ id: z.number(), token: z.string() }).parse(JSON.parse(tokenJson));
      const base = `/SR/Report/Token/${id}/0`;
      return { base, ...parseReport(await text(`${base}/${token}`)) };
    },
  };
}

function limiter(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active < limit) active++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

const chartSlot = limiter(CHART_CONCURRENCY);

const fetchChart = (baseUrl: string, url: string) =>
  retry(
    async () => {
      const response = await fetch(new URL(url, baseUrl), { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok || response.headers.get("content-type") !== "image/png") throw new Error(`${response.status} for ${url}`);
      return Buffer.from(await response.arrayBuffer());
    },
    { delay: (attempt) => attempt * 2000 },
  );

type Rendered = Awaited<ReturnType<Awaited<ReturnType<typeof openReport>>["report"]>>;

async function readAnswerCounts(baseUrl: string, { base, charts, answers, means }: Rendered): Promise<Round["answerCounts"]> {
  const entries = await Promise.all(
    QUESTIONS.map(async (question: Question) => {
      const chart = charts[question];
      const mean = means[question];
      if (!chart || mean === undefined) return [];
      try {
        const png = await chartSlot(() => fetchChart(baseUrl, `${base}/getreportchart.png${chart}&w=${CHART_WIDTH}`));
        const counts = parseAnswerChart(png, answers, mean);
        return counts ? [[question, counts] as const] : [];
      } catch (error) {
        console.warn(`No ${question} chart at ${base}: ${error instanceof Error ? error.message : String(error)}`);
        return [];
      }
    }),
  );
  return Object.fromEntries(entries.flat());
}

async function crawlReport(evalUrl: string, yearsCount: number, reportId: number): Promise<Round[]> {
  let report = await openReport(evalUrl, reportId);
  const years = report.years.toSorted((a, b) => a.label.localeCompare(b.label)).slice(-yearsCount);
  console.log(`Report ${reportId}: ${report.programmes.length} programmes, ${years.map((y) => y.label).join(", ")}`);

  const titles = new Map<number, string>();
  for (let i = 0; i < report.programmes.length; i += PROGRAMMES_PER_SEARCH) {
    for (const { id, title } of await report.search(report.programmes.slice(i, i + PROGRAMMES_PER_SEARCH), years)) titles.set(id, title);
  }
  const surveys = [...titles].flatMap(([id, title]) => {
    const course = parseTitle(title);
    if (!course) console.warn(`Skipping "${title}": no course code or academic year`);
    return course ? [{ id, title, course }] : [];
  });
  console.log(`Report ${reportId}: ${surveys.length} surveys`);

  const rounds: Round[] = [];
  const downloading: Promise<void>[] = [];
  for (const [index, { id, title, course }] of surveys.entries()) {
    try {
      const rendered = await retry(() => report.report(id), {
        delay: (attempt) => attempt * 2000,
        onRetry: async () => {
          report = await openReport(evalUrl, reportId);
        },
      });
      const { respondents, answers, minutes, means } = rendered;
      downloading.push(
        readAnswerCounts(evalUrl, rendered).then((answerCounts) => {
          rounds.push({ ...course, respondents, answers, minutes, means, answerCounts });
        }),
      );
      if (downloading.length >= PIPELINE_DEPTH) await downloading.shift();
    } catch (error) {
      console.warn(`Skipping "${title}" (${id}): ${error instanceof Error ? error.message : String(error)}`);
    }
    if ((index + 1) % 250 === 0) console.log(`Report ${reportId}: ${index + 1}/${surveys.length}`);
  }
  await Promise.all(downloading);
  const skipped = surveys.length - rounds.length;
  if (skipped > surveys.length * MAX_SKIPPED_SHARE) throw new Error(`Report ${reportId}: ${skipped} of ${surveys.length} surveys failed`);
  return rounds;
}

/** Keeps the best copy of each round (more answered questions, then more answers), sorted by course/year/periods. */
export function dedupe(rounds: readonly Round[]): Round[] {
  const byKey = new Map<string, Round>();
  for (const round of rounds) {
    const key = `${round.code} ${round.academicYear} ${round.periods}`;
    const prev = byKey.get(key);
    if (!prev || (Object.keys(round.answerCounts).length - Object.keys(prev.answerCounts).length || round.answers - prev.answers) > 0) {
      byKey.set(key, round);
    }
  }
  return [...byKey.values()].toSorted(
    (a, b) => a.code.localeCompare(b.code) || a.academicYear - b.academicYear || (a.periods ?? "").localeCompare(b.periods ?? ""),
  );
}

async function main() {
  const env = z
    .object({
      EVAL_URL: z.url().default("https://course-eval.portal.chalmers.se"),
      OUT_FILE: z.string().default("data/evaluations.json"),
      YEARS: z.coerce.number().int().positive().default(EVALUATION_YEARS),
    })
    .parse(process.env);
  const crawled: Round[] = [];
  for (const reportId of REPORT_IDS) crawled.push(...(await crawlReport(env.EVAL_URL, env.YEARS, reportId)));
  const rounds = dedupe(crawled);
  const missing = missingQuestions(rounds, MAX_MISSING_QUESTION_SHARE);
  if (missing.length) {
    const lines = missing.map(
      (m) => `${m.academicYear}/${m.academicYear + 1} ${m.question}: missing in ${m.missing} of ${m.rounds} rounds`,
    );
    throw new Error(`Unrecognised standard questions. Check QUESTION_TEXT in scripts/evaluation-pages.ts.\n${lines.join("\n")}`);
  }
  await writeJsonLines(env.OUT_FILE, { fetchedAt: new Date().toISOString() }, "rounds", rounds);
  console.log(`Wrote ${rounds.length} rounds for ${new Set(rounds.map((r) => r.code)).size} courses to ${env.OUT_FILE}`);
  for (const q of QUESTIONS) {
    const withCounts = rounds.filter((r) => r.answerCounts[q]).length;
    const asked = rounds.filter((r) => r.means[q] !== undefined).length;
    console.log(`${q}: answer counts for ${withCounts} of ${asked} rounds`);
  }
}

if (import.meta.main) await main();
