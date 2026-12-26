/**
 * Reads chalmerstenta.se, where students share old exams of about 250 courses. Its sitemap lists the course pages, and
 * each course page is a table of dates with a link to the paper and one to the solutions.
 */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { underTheirCourse } from "./covers.ts";
import { knownDate } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

/** The site has moved between domains before, so this is the only place that names it. */
const BASE_URL = "https://chalmerstenta.se";
const CONCURRENCY = 3;

const KINDS: Record<string, SourcedPaper["kind"]> = { Tenta: "exam", Dugga: "quiz" };
/** What the solution cell says when the paper's own file has the solutions, and when there are none. */
const INCLUDED = "[Inkluderat]";
const MISSING = "[Saknas]";

const ROW = /<tr>([\s\S]*?)<\/tr>/g;
const CELL = /<td[^>]*>([\s\S]*?)<\/td>/g;
const LINK = /<a href="([^"]+)"/;
const DATE = /^([\d?]{4})-([\d?]{2})-([\d?]{2})$/;

export const courseCodesOf = (sitemap: string) =>
  [...sitemap.matchAll(/<loc>[^<]*\/kurs\/([^<]+)<\/loc>/g)].map(([, code]) => decodeURIComponent(code!));

const resolve = (href: string) => new URL(href, BASE_URL).href;

/** The papers of a course page. A row that does not read as expected throws, since the site has changed then. */
export function papersOfPage(html: string, code: string): Omit<SourcedPaper, "source">[] {
  const [head, ...rows] = [...html.matchAll(ROW)].map(([, row]) => [...row!.matchAll(CELL)].map(([, cell]) => cell!.trim()));
  if (head?.[0] !== "Datum") throw new Error(`${code}: no table of exams`);
  return rows.map(([date = "", type = "", paperCell = "", solutionCell = ""]) => {
    const kind = KINDS[type];
    const paper = LINK.exec(paperCell)?.[1];
    const solution = LINK.exec(solutionCell)?.[1] ?? { [INCLUDED]: paper, [MISSING]: null }[solutionCell];
    const [, year, month, day] = DATE.exec(date) ?? [];
    if (!year || !kind || !paper || solution === undefined) {
      throw new Error(`${code}: cannot read the row ${JSON.stringify([date, type, paperCell, solutionCell])}`);
    }
    // "2012-03-??" is known to the month, and "????-10-22" not at all.
    return {
      code,
      date: year.includes("?") ? null : knownDate(year, month, day),
      kind,
      paper: resolve(paper),
      solution: solution && resolve(solution),
    };
  });
}

export const chalmerstenta: ExamSource = {
  name: "chalmerstenta",
  async fetchPapers(onLeftOut) {
    const codes = courseCodesOf(await fetchText(`${BASE_URL}/sitemap.xml`));
    const pages = await readMost(codes, CONCURRENCY, onLeftOut, async (code) =>
      papersOfPage(await fetchText(`${BASE_URL}/kurs/${encodeURIComponent(code)}`), code),
    );
    return underTheirCourse(pages.flat());
  },
};
