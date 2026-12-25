/** Reads chalmerstenta.se from its sitemap and per-course tables. */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { underTheirCourse } from "./covers.ts";
import { knownDate } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://chalmerstenta.se";
const KINDS: Record<string, SourcedPaper["kind"]> = { Tenta: "exam", Dugga: "quiz" };
const LINK = /<a href="([^"]+)"/;

export const courseCodesOf = (sitemap: string) =>
  [...sitemap.matchAll(/<loc>[^<]*\/kurs\/([^<]+)<\/loc>/g)].map(([, code]) => decodeURIComponent(code!));

export function papersOfPage(html: string, code: string): Omit<SourcedPaper, "source">[] {
  const [head, ...rows] = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
    [...row!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => cell!.trim()),
  );
  if (head?.[0] !== "Datum") throw new Error(`${code}: no table of exams`);
  return rows.map(([date = "", type = "", paperCell = "", solutionCell = ""]) => {
    const kind = KINDS[type];
    const paper = LINK.exec(paperCell)?.[1];
    const solution = LINK.exec(solutionCell)?.[1] ?? { "[Inkluderat]": paper, "[Saknas]": null }[solutionCell];
    const [, year, month, day] = /^([\d?]{4})-([\d?]{2})-([\d?]{2})$/.exec(date) ?? [];
    if (!year || !kind || !paper || solution === undefined) {
      throw new Error(`${code}: cannot read the row ${JSON.stringify([date, type, paperCell, solutionCell])}`);
    }
    return {
      code,
      date: year.includes("?") ? null : knownDate(year, month, day),
      kind,
      paper: new URL(paper, BASE_URL).href,
      solution: solution && new URL(solution, BASE_URL).href,
    };
  });
}

export const chalmerstenta: ExamSource = {
  name: "chalmerstenta",
  async fetchPapers(onLeftOut) {
    const codes = courseCodesOf(await fetchText(`${BASE_URL}/sitemap.xml`));
    const pages = await readMost(codes, 3, onLeftOut, async (code) =>
      papersOfPage(await fetchText(`${BASE_URL}/kurs/${encodeURIComponent(code)}`), code),
    );
    return underTheirCourse(pages.flat());
  },
};
