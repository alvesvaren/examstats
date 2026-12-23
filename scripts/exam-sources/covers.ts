/**
 * What the first pages of some papers say that the sites with them do not. The student archives chalmerstenta.se and
 * indomet.github.io have the same papers, each listed under one course and day.
 */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

type Paper = Omit<SourcedPaper, "source">;

/** The days whose files in the archives are the minutes of a course board meeting, or another course's exam. */
const MISFILED: Readonly<Record<string, string>> = {
  BOM225: "2022-01-10",
  BOM370: "2022-01-15",
  DAT038: "2021-04-07",
  DAT043: "2020-08-19",
  DAT055: "2022-03-17",
  ESS101: "2020-01-09",
  KFK163: "2022-01-03",
};

/** The course on the exam itself, by the course and the day that the archives have. */
const COURSES_ON_COVERS: Readonly<Record<string, string>> = { "IMS145 2020-10-30": "SEE095" };

/**
 * Exams that a site lists under a course or a day that they are not of, by the end of their address, after the course
 * when another course has the same link rightly. The right course and day have them too.
 */
const IN_WRONG_FOLDER = [
  "/courses/19854/files/2257804",
  "MVE610 https://canvas.chalmers.se/courses/33150/files/3812391",
  "/d/1FL-CWDZLoKXdasnPG9vhRCKKMfJfIjUm/view",
  "/d/1HuGUKXTlq3gqyzf2d2Ftk32lPnfz4Hm6/view",
  "/d/13-QP6VIvYGaXhDbO7HSFhztkikaTfqbq/view",
];

/** The day on the exam itself, by the end of its address. The site has another day, or the results have the day they came. */
const DAYS_ON_COVERS: Readonly<Record<string, string>> = {
  "/IMS145/20260601-tenta.pdf": "2026-01-07",
  "/dat516/Tentor/apyth_2025-08-01_TL.pdf": "2025-08-22",
  "/mve162/Tentor/odematmod_2026-06-0_TL.pdf": "2026-06-01",
  "/courses/38982/files/4807688": "2026-06-01",
  "/courses/36868/files/4874395": "2026-08-20",
  "/courses/22309/files/2849549": "2023-08-21",
  "/courses/36868/files/4523743": "2026-01-16",
  "/courses/36868/files/4858566": "2026-04-09",
  "/courses/7576/files/335338": "2020-01-08",
};

const addressOf = ({ paper, solution }: Paper) => paper ?? solution ?? "";

/** `papers` of an archive without the misfiled ones, or under the course that they are of. */
export const underTheirCourse = (papers: readonly Paper[]): Paper[] =>
  papers
    .filter(({ code, date }) => MISFILED[code] !== date)
    .map((paper) => ({ ...paper, code: COURSES_ON_COVERS[`${paper.code} ${paper.date}`] ?? paper.code }));

export const isInItsFolder = (paper: Paper) => !IN_WRONG_FOLDER.some((end) => `${paper.code} ${addressOf(paper)}`.endsWith(end));

/** `paper` on the day that its first page says. */
export function onDayOfCover(paper: SourcedPaper): SourcedPaper {
  const address = addressOf(paper);
  const [, date] = Object.entries(DAYS_ON_COVERS).find(([end]) => address.endsWith(end)) ?? [];
  if (!date) return paper;
  const { sitting: _, otherDate: __, variant, ...rest } = paper;
  return { ...rest, date, ...(!paper.sitting && variant && { variant }) };
}
