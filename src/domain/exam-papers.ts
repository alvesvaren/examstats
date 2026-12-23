import { z } from "zod";
import { isExam, type Part } from "./course-stats.ts";

/** Links come from other sites, so only web addresses pass. */
const webUrl = z.url({ protocol: /^https?$/ });

/** A day, or only the month or year when the source knows no more. */
const paperDate = z.union([z.iso.date(), z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)]);

export const examPaperSchema = z.object({
  /** Null when the source does not say when the exam was. */
  date: paperDate.nullable(),
  /** A quiz is a "dugga", a smaller test during the course. */
  kind: z.enum(["exam", "quiz"]),
  /** Null when the source has only the solutions. They often repeat the problems. */
  paper: webUrl.nullable(),
  /** The same address as `paper` when the solutions are in the same file, and null when the source has none. */
  solution: webUrl.nullable(),
});

/** The committed file that `pnpm exams` writes and `pnpm snapshot` reads. It holds links only, never the papers. */
export const examPapersFileSchema = z.object({
  /** By course code, then by date, with those without a date first. */
  papers: z.array(examPaperSchema.extend({ code: z.string(), source: z.string() })),
});

export type ExamPaper = z.infer<typeof examPaperSchema>;
export type ExamPapersFile = z.infer<typeof examPapersFileSchema>;
export type SourcedPaper = ExamPapersFile["papers"][number];

/** The link that a paper always has. */
export const linkOf = ({ paper, solution }: ExamPaper) => paper ?? solution ?? "";

/** The length of a date with its day, such as "2026-01-15". */
const FULL_DATE_LENGTH = 10;

/** Papers of the same day and kind are the same exam. A month or a year can have several exams, so there only the address tells. */
const examKey = (paper: ExamPaper) => (paper.date?.length === FULL_DATE_LENGTH ? `${paper.date} ${paper.kind}` : linkOf(paper));

const has = ({ paper, solution }: ExamPaper) => Number(paper !== null) + Number(solution !== null);

/**
 * A course's papers, newest first and those without a date last, with one per exam. When sources share
 * an exam, the first one with both the paper and solutions wins. When none has both, each link comes from the first that has it.
 */
export const papersOf = (papers: readonly ExamPaper[]): ExamPaper[] =>
  [...Map.groupBy(papers, examKey).values()]
    .map(
      (same) =>
        same.find((paper) => has(paper) === 2) ?? {
          ...same[0]!,
          paper: same.find((p) => p.paper)?.paper ?? null,
          solution: same.find((p) => p.solution)?.solution ?? null,
        },
    )
    .toSorted((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.kind.localeCompare(b.kind));

/**
 * The grades of the exam a paper was given at, or null when the results have no exam that day. Labs and hand-ins
 * sometimes get their results on the day of an exam, so only exam parts count.
 */
export function gradesOfPaper({ date, kind }: ExamPaper, parts: readonly Part[]) {
  if (kind !== "exam") return null;
  const sittings = parts.filter(isExam).flatMap((part) => part.sittings);
  return sittings.find((sitting) => sitting.date === date)?.grades ?? null;
}

/** The sites `papers` link to, such as "chalmerstenta.se", in the order they first appear. */
export const hostsOf = (papers: readonly ExamPaper[]) => [
  ...new Set(papers.map((paper) => new URL(linkOf(paper)).host.replace(/^www\./, ""))),
];
