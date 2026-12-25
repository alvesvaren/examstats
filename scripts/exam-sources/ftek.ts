/** Reads Veckobladeriet on ftek.se, pausing between pages to avoid 503 throttling. */
import { setTimeout as sleep } from "node:timers/promises";
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { decodeHtml } from "../plain-text.ts";
import { knownDate } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://ftek.se";
const NAME =
  /[_ ](\d{4})(?:[-_]?(0[1-9]|1[0-2]|xx))?(?:[-_]?(0[1-9]|[12]\d|3[01]|\d|xx))?(?:[-_](dugga))?(?:[-_ ]+(T|D)?(L|S)?S?\d?)?(?:\.pdf)?$/i;

export const coursePagesOf = (index: string) => [
  ...new Set([...index.matchAll(/href=["']https:\/\/ftek\.se\/kurs\/([a-z]{3}\d{3}(?:-\d)?)\/?["']/g)].map(([, code]) => code!)),
];

export function papersOfPage(html: string): Omit<SourcedPaper, "source">[] {
  const parsed = [...html.matchAll(/href='([^']*\/vbl-documents\/([^/']+)\/([^']+)\.pdf)'/g)].flatMap(
    ([, href = "", code = "", path = ""]) => {
      const name = NAME.exec(path);
      if (!name || !/^(.*\/)?(tent|dugg|omtent|exams)[^/]*\//i.test(path) || /KTH/.test(path)) return [];
      const [, year, month, day, quiz, paper, solution] = name;
      return [
        {
          code: code.toUpperCase(),
          date: knownDate(year!, month, day),
          kind: quiz || paper?.toUpperCase() === "D" || /(^|\/)dugg/i.test(path) ? ("quiz" as const) : ("exam" as const),
          url: new URL(decodeHtml(href), BASE_URL).href,
          hasPaper: Boolean(paper) || !solution,
          hasSolution: Boolean(solution),
        },
      ];
    },
  );
  const files = [...new Map(parsed.map((file) => [file.url, file])).values()];
  const solutions = files.filter((f) => !f.hasPaper);
  return files
    .filter((f) => f.hasPaper)
    .map(({ code, date, kind, url, hasSolution }) => ({
      code,
      date,
      kind,
      paper: url,
      solution: hasSolution ? url : (solutions.find((s) => s.date === date && s.kind === kind)?.url ?? null),
    }));
}

export const ftek: ExamSource = {
  name: "ftek",
  async fetchPapers(onLeftOut) {
    const pages = coursePagesOf(await fetchText(`${BASE_URL}/kurser/`));
    return (
      await readMost(pages, 1, onLeftOut, async (page) => {
        await sleep(1500);
        return papersOfPage(await fetchText(`${BASE_URL}/kurs/${page}/`));
      })
    ).flat();
  },
};
