/**
 * What the first pages of some papers say that the sites with them do not. The student archives chalmerstenta.se and
 * indomet.github.io have the same papers, each listed under one course and day.
 */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

type Paper = Omit<SourcedPaper, "source">;

/** The days whose files are the minutes of a course board meeting, or solutions of another course's exam. */
const MISFILED: Readonly<Record<string, string>> = {
  BOM370: "2022-01-15",
  DAT038: "2021-04-07",
  DAT043: "2020-08-19",
  DAT055: "2022-03-17",
  ESS101: "2020-01-09",
  KFK163: "2022-01-03",
};

/** The day on the exam itself, by the end of its address. The site has another day, or the results have the day they came. */
const DAYS_ON_COVERS: Readonly<Record<string, string>> = {
  "/IMS145/20260601-tenta.pdf": "2026-01-07",
  "/dat516/Tentor/apyth_2025-08-01_TL.pdf": "2025-08-22",
  "/mve162/Tentor/odematmod_2026-06-0_TL.pdf": "2026-06-01",
  "/courses/38982/files/4807688": "2026-06-01",
  "/courses/36868/files/4874395": "2026-08-20",
  "/courses/22309/files/2849549": "2023-08-21",
};

/** `papers` of an archive without the misfiled ones. */
export const withoutMisfiled = (papers: readonly Paper[]): Paper[] => papers.filter(({ code, date }) => MISFILED[code] !== date);

/** `paper` on the day that its first page says. */
export function onDayOfCover(paper: SourcedPaper): SourcedPaper {
  const address = paper.paper ?? paper.solution ?? "";
  const [, date] = Object.entries(DAYS_ON_COVERS).find(([end]) => address.endsWith(end)) ?? [];
  if (!date) return paper;
  const { sitting: _, otherDate: __, variant, ...rest } = paper;
  return { ...rest, date, ...(!paper.sitting && variant && { variant }) };
}
