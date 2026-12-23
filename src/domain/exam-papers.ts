import { z } from "zod";
import { isExam, type Part } from "./course-stats.ts";

/** Links come from other sites, so only web addresses pass. */
const webUrl = z.url({ protocol: /^https?$/ });

/** A day, or only the month or year when the source knows no more. */
const paperDate = z.union([z.iso.date(), z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)]);

export const examPaperSchema = z.object({
  /** Null when the source does not say when the exam was. */
  date: paperDate.nullable(),
  /** The other day that a name such as "180820" can mean, or one with two years. It counts when only that day had an exam. */
  otherDate: z.iso.date().optional(),
  /** A quiz is a "dugga", a smaller test during the course. */
  kind: z.enum(["exam", "quiz"]),
  /** Tells exams of the same day apart, such as "FM" and "EM" for a morning and an afternoon. */
  variant: z.string().optional(),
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
/** The length of a date without its day, such as "2026-01". */
const MONTH_LENGTH = 7;

const has = ({ paper, solution }: ExamPaper) => Number(paper !== null) + Number(solution !== null);

const examSittings = (parts: readonly Part[]) => parts.filter(isExam).flatMap((part) => part.sittings);

const yearAfter = (date: string) => `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;

/**
 * `papers` with their dates settled by the course's results and by each other. A name that can mean two days means the
 * one with an exam, and a month with a single exam gives its day.
 */
function withDays(papers: readonly ExamPaper[], parts: readonly Part[]): ExamPaper[] {
  const sittings = new Set(examSittings(parts).map((sitting) => sitting.date));
  const certain = papers.flatMap(({ date, otherDate }) => (date && !otherDate ? [date] : []));
  const ordered = [...sittings].toSorted();
  const firstSitting = ordered[0] ?? "";
  const lastSitting = ordered.at(-1) ?? "";
  const firstCertain = certain.toSorted()[0] ?? firstSitting;
  const read = papers.map(({ otherDate, ...paper }) => {
    const isKnown = sittings.has(paper.date ?? "") || certain.includes(paper.date ?? "");
    // The results do not go back to every exam, so they say nothing of a day before the first when the papers go back that far.
    // Solutions without their exam are likelier to be of a day that had one.
    const isOlder = paper.paper !== null && (paper.date ?? "") < firstSitting && (paper.date ?? "") >= firstCertain;
    // The results of a new exam can come weeks after its paper.
    const isNewer = (paper.date ?? "") > lastSitting && (paper.date ?? "") <= yearAfter(lastSitting);
    const isMoved = paper.kind === "exam" && otherDate && !isKnown && !isOlder && !isNewer && sittings.has(otherDate);
    return isMoved ? { ...paper, date: otherDate } : paper;
  });
  const days = new Set([
    ...sittings,
    ...read.flatMap(({ date, kind }) => (kind === "exam" && date?.length === FULL_DATE_LENGTH ? [date] : [])),
  ]);
  return read.map((paper) => {
    const { date, kind } = paper;
    if (kind !== "exam" || date?.length !== MONTH_LENGTH) return paper;
    const [day, ...others] = [...days].filter((known) => known.startsWith(date));
    return day && others.length === 0 ? { ...paper, date: day } : paper;
  });
}

/**
 * Groups the papers of the same exam: those of the same day, kind and variant, and those of a month that every site has
 * only one paper of. A year, or a month with several papers on a site, can have several exams, so there only the address tells.
 */
function byExam(papers: readonly ExamPaper[], parts: readonly Part[]): ExamPaper[][] {
  const sittings = examSittings(parts);
  return [...Map.groupBy(papers, ({ date, kind, variant = "" }) => `${date} ${kind} ${variant}`).values()].flatMap((same) => {
    const { date } = same[0]!;
    if (date?.length === FULL_DATE_LENGTH) return [same];
    const hosts = new Set(same.map((paper) => new URL(linkOf(paper)).host));
    const days = new Set(sittings.flatMap((sitting) => (date && sitting.date.startsWith(date) ? [sitting.date] : [])));
    if (date?.length === MONTH_LENGTH && hosts.size === same.length && days.size <= 1) return [same];
    return [...Map.groupBy(same, linkOf).values()];
  });
}

/**
 * A course's papers, newest first and those without a date last, with one per exam. When sources share
 * an exam, the first one with both the paper and solutions wins. When none has both, each link comes from the first that has it.
 */
export const papersOf = (papers: readonly ExamPaper[], parts: readonly Part[]): ExamPaper[] =>
  byExam(withDays(papers, parts), parts)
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
  return examSittings(parts).find((sitting) => sitting.date === date)?.grades ?? null;
}

/** The sites `papers` link to, such as "chalmerstenta.se", in the order they first appear. */
export const hostsOf = (papers: readonly ExamPaper[]) => [
  ...new Set(papers.map((paper) => new URL(linkOf(paper)).host.replace(/^www\./, ""))),
];
