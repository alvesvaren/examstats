/**
 * What the first pages of some papers say that the student archives chalmerstenta.se and indomet.github.io do not. They
 * have the same papers, each listed under one course and day.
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

/** The day on the exam itself, by its course and the day that the archives have. */
const MISDATED: Readonly<Record<string, string>> = { "IMS145 2026-06-01": "2026-01-07" };

/** `papers` of an archive without the misfiled ones, on the days that the papers themselves say. */
export const readCovers = (papers: readonly Paper[]): Paper[] =>
  papers
    .filter(({ code, date }) => MISFILED[code] !== date)
    .map((paper) => ({ ...paper, date: MISDATED[`${paper.code} ${paper.date}`] ?? paper.date }));
