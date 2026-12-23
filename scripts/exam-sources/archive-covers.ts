/**
 * What the first pages of some papers say that the student archives chalmerstenta.se and indomet.github.io do not. They
 * have the same papers, each listed under one course and day.
 */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

type Paper = Omit<SourcedPaper, "source">;

/** The other course that sat the same exam, as in "LET924/KBT320/LET923". */
const SHARED_EXAMS: readonly { code: string; other: string; dates: readonly string[] }[] = [
  { code: "LET924", other: "KBT320", dates: ["2021-01-12", "2022-01-11", "2023-01-07", "2023-02-17", "2024-01-08", "2024-02-16"] },
  { code: "EDA344", other: "LEU062", dates: ["2022-03-16", "2022-05-31"] },
  { code: "IMS145", other: "IMS140", dates: ["2024-10-26", "2025-01-09"] },
  { code: "MHA021", other: "VSM167", dates: ["2020-04-08"] },
  { code: "TEK420", other: "TEK421", dates: ["2020-03-17"] },
];

/** The days whose files are the minutes of a course board meeting, or solutions of another course's exam. */
const MISFILED: Readonly<Record<string, string>> = {
  BOM370: "2022-01-15",
  DAT038: "2021-04-07",
  DAT043: "2020-08-19",
  DAT055: "2022-03-17",
  ESS101: "2020-01-09",
  KFK163: "2022-01-03",
};

/** `papers` of an archive without the misfiled ones, and with those of a shared exam for each of its courses. */
export const readCovers = (papers: readonly Paper[]): Paper[] =>
  papers
    .filter(({ code, date }) => MISFILED[code] !== date)
    .flatMap((paper) => [
      paper,
      ...SHARED_EXAMS.filter(({ code, dates }) => code === paper.code && paper.date && dates.includes(paper.date)).map(({ other }) => ({
        ...paper,
        code: other,
      })),
    ]);
