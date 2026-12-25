import { z } from "zod";
import { DAY_MS, isExam, type Part, type Sitting } from "./course-stats.ts";
import { attemptsOf } from "./grades.ts";

const webUrl = z.url({ protocol: /^https?$/ });
const paperDate = z.union([z.iso.date(), z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)]);

export const PAPER_LINKS = ["paper", "solution"] as const;
export const PAPER_KINDS = ["exam", "quiz"] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];

export const examPaperSchema = z.object({
  date: paperDate.nullable(),
  /** Ambiguous second date (e.g. "180820"); used when only that day had an exam. */
  otherDate: z.iso.date().optional(),
  kind: z.enum(PAPER_KINDS),
  variant: z.string().optional(),
  /** Sitting number within its year (1 = regular) when the source gives only a year or study year. */
  sitting: z.object({ number: z.int().min(1), isStudyYear: z.boolean() }).optional(),
  paper: webUrl.nullable(),
  solution: webUrl.nullable(),
  needsLogin: z.array(z.enum(PAPER_LINKS)).optional(),
});

export const examPapersFileSchema = z.object({
  papers: z.array(examPaperSchema.extend({ code: z.string(), source: z.string() })),
});

export const sharedExamsFileSchema = z.object({
  exams: z.array(z.object({ date: z.iso.date(), codes: z.array(z.string()).min(2) })),
});

export type ExamPaper = z.infer<typeof examPaperSchema>;
export type ExamPapersFile = z.infer<typeof examPapersFileSchema>;
export type SourcedPaper = ExamPapersFile["papers"][number];
export type SharedExamsFile = z.infer<typeof sharedExamsFileSchema>;

const FULL_DATE_LENGTH = 10;
const MONTH_LENGTH = 7;
/** Re-exam spacing and regular-exam detection thresholds. */
const RE_EXAM_DAYS = 330;
const MIN_REGULAR = 10;
const MIN_REGULAR_SHARE = 0.5;
const MIN_DAYS_APART = 60;
const MAX_DAYS_LATE = 90;
const MAX_SITTINGS = 3;

export const linkOf = ({ paper, solution }: ExamPaper) => paper ?? solution ?? "";
const examSittings = (parts: readonly Part[]) => parts.filter(isExam).flatMap((part) => part.sittings);
const yearAfter = (date: string) => `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const middleOf = (numbers: readonly number[]) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;
const monthOf = ({ date }: { date: string }) => Number(date.slice(5, 7));

/** Papers by course code, borrowing shared exams across their courses and settling month-only dates when unique. */
export function papersByCourse(sourced: readonly SourcedPaper[], shared: SharedExamsFile["exams"]): Map<string, SourcedPaper[]> {
  const days = Map.groupBy(
    shared.flatMap(({ date, codes }) => codes.map((code) => ({ month: `${code} ${date.slice(0, MONTH_LENGTH)}`, date }))),
    ({ month }) => month,
  );
  const papers = sourced.map((paper) => {
    const [only, ...others] = days.get(`${paper.code} ${paper.date}`) ?? [];
    return paper.kind === "exam" && others.length === 0 && only ? { ...paper, date: only.date } : paper;
  });
  const byCode = Map.groupBy(papers, ({ code }) => code);
  const borrowed = shared.flatMap(({ date, codes }) => {
    const ofDay = codes.flatMap((code) => (byCode.get(code) ?? []).filter((p) => p.date === date && p.kind === "exam"));
    return codes.flatMap((code) => ofDay.filter((p) => p.code !== code).map((p) => ({ ...p, code })));
  });
  // Drop a course's own vaguer link to the same URL when a shared exam already supplies its day.
  const links = new Set(borrowed.map((p) => `${p.code} ${linkOf(p)}`));
  const own = papers.filter((p) => p.date?.length === FULL_DATE_LENGTH || !links.has(`${p.code} ${linkOf(p)}`));
  return Map.groupBy([...own, ...borrowed], ({ code }) => code);
}

/** Exam days in order, plus the usual month, size and next-sitting wait of the regular exam. */
function examDays(sittings: readonly Sitting[]) {
  const days = [...Map.groupBy(sittings, ({ date }) => date)]
    .map(([date, same]) => ({ date, students: same.reduce((sum, { grades }) => sum + attemptsOf(grades), 0) }))
    .toSorted((a, b) => a.date.localeCompare(b.date));
  const largest = (list: typeof days) => list.toSorted((a, b) => b.students - a.students)[0];
  const regulars = [...Map.groupBy(days, ({ date }) => date.slice(0, 4)).values()].flatMap((year) => largest(year) ?? []);
  const [month = []] = [...Map.groupBy(regulars, monthOf).values()].toSorted((a, b) => b.length - a.length);
  const waits = regulars.flatMap((regular) => {
    const next = days.find(({ date }) => daysBetween(regular.date, date) >= MIN_DAYS_APART);
    return next && daysBetween(regular.date, next.date) < RE_EXAM_DAYS ? [daysBetween(regular.date, next.date)] : [];
  });
  return {
    days,
    largest,
    usualWait: middleOf(waits),
    usualMonth: month[0] && monthOf(month[0]),
    usualStudents: middleOf(regulars.map(({ students }) => students)),
  };
}

/** Resolves a sitting-numbered paper to its exam day from results, or its certain year; null if ambiguous. */
function onDayOfSitting({ sitting, ...paper }: ExamPaper, stats: ReturnType<typeof examDays>): ExamPaper | null {
  if (!sitting || !paper.date) return paper;
  const { number, isStudyYear } = sitting;
  const { days, largest, usualMonth, usualStudents, usualWait } = stats;
  const next = yearAfter(paper.date);
  if (!usualMonth) return number === 1 && !isStudyYear ? paper : null;
  const isAutumn = usualMonth > 7;
  const isWinter = usualMonth <= 2 || usualMonth === 12;
  if (isStudyYear ? !isAutumn && !isWinter : isWinter) return null;

  const [from, to] = isStudyYear ? [`${paper.date}-07`, `${next}-07`] : [paper.date, next];
  const regular = largest(days.filter(({ date }) => date >= from && date < to));
  if (regular && regular.students >= Math.max(MIN_REGULAR, usualStudents * MIN_REGULAR_SHARE)) {
    const near = days.filter(({ date }) => Math.abs(daysBetween(regular.date, date)) < MIN_DAYS_APART);
    const sameYear = days.filter(({ date }) => date >= regular.date && daysBetween(regular.date, date) < RE_EXAM_DAYS);
    const day = near.length === 1 && sameYear.length <= MAX_SITTINGS ? sameYear[number - 1] : undefined;
    const isLate = day && number === 2 && sameYear.length < MAX_SITTINGS && daysBetween(regular.date, day.date) > usualWait + MAX_DAYS_LATE;
    const { variant, ...single } = paper;
    const part = variant?.split(" ")[1];
    if (day && !isLate) return { ...single, ...(part && { variant: part }), date: day.date };
  }
  if (isAutumn && usualMonth < 12) return { ...paper, date: number === 1 ? paper.date : next };
  if (isStudyYear) return { ...paper, date: next };
  // Second re-exam of a May exam can fall in January.
  return number < MAX_SITTINGS || usualMonth < 5 ? paper : null;
}

/** Settles ambiguous six-digit dates and month-only dates against results and certain paper dates. */
function withDays(papers: readonly ExamPaper[], sittings: ReadonlySet<string>): ExamPaper[] {
  const certain = papers.flatMap(({ date, otherDate }) => (date && !otherDate ? [date] : []));
  const ordered = [...sittings].toSorted();
  const firstSitting = ordered[0] ?? "";
  const lastSitting = ordered.at(-1) ?? "";
  const firstCertain = certain.toSorted()[0] ?? firstSitting;
  const read = papers.map(({ otherDate, ...paper }) => {
    const date = paper.date ?? "";
    const isKnown = sittings.has(date) || certain.includes(date);
    const isOlder = paper.paper !== null && date < firstSitting && date >= firstCertain;
    const isNewer = date > lastSitting && date <= yearAfter(lastSitting);
    return paper.kind === "exam" && otherDate && !isKnown && !isOlder && !isNewer && sittings.has(otherDate)
      ? { ...paper, date: otherDate }
      : paper;
  });
  const days = new Set([
    ...sittings,
    ...read.flatMap(({ date, kind }) => (kind === "exam" && date?.length === FULL_DATE_LENGTH ? [date] : [])),
  ]);
  return read.map((paper) => {
    if (paper.kind !== "exam" || paper.date?.length !== MONTH_LENGTH) return paper;
    const [day, ...others] = [...days].filter((known) => known.startsWith(paper.date!));
    return day && others.length === 0 ? { ...paper, date: day } : paper;
  });
}

function byExam(papers: readonly ExamPaper[], sittings: readonly Sitting[]): ExamPaper[][] {
  return [...Map.groupBy(papers, ({ date, kind, variant = "" }) => `${date} ${kind} ${variant}`).values()].flatMap((same) => {
    const { date } = same[0]!;
    if (date?.length === FULL_DATE_LENGTH) return [same];
    const hosts = new Set(same.map((p) => new URL(linkOf(p)).host));
    const days = new Set(sittings.flatMap((s) => (date && s.date.startsWith(date) ? [s.date] : [])));
    if (date?.length === MONTH_LENGTH && hosts.size === same.length && days.size <= 1) return [same];
    return [...Map.groupBy(same, linkOf).values()];
  });
}

function merged(same: readonly ExamPaper[]): ExamPaper {
  const complete = same.find((p) => p.paper !== null && p.solution !== null && !p.needsLogin);
  if (complete) return complete;
  const sourceOf = (link: (typeof PAPER_LINKS)[number]) => {
    const linked = same.filter((p) => p[link]);
    return linked.find((p) => !p.needsLogin?.includes(link)) ?? linked[0];
  };
  const { needsLogin: _, ...first } = same[0]!;
  const needsLogin = PAPER_LINKS.filter((link) => sourceOf(link)?.needsLogin?.includes(link));
  return {
    ...first,
    paper: sourceOf("paper")?.paper ?? null,
    solution: sourceOf("solution")?.solution ?? null,
    ...(needsLogin.length > 0 && { needsLogin }),
  };
}

/** Course's deduplicated papers, newest first (undated last), preferring complete and open links. */
export function papersOf(papers: readonly ExamPaper[], parts: readonly Part[]): ExamPaper[] {
  const sittings = examSittings(parts);
  let stats: ReturnType<typeof examDays> | undefined;
  const resolved = papers.flatMap((paper) => (paper.sitting ? (onDayOfSitting(paper, (stats ??= examDays(sittings))) ?? []) : [paper]));
  const settled = withDays(resolved, new Set(sittings.map((s) => s.date)));
  return byExam(settled, sittings)
    .map(merged)
    .toSorted((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.kind.localeCompare(b.kind));
}

export const gradesOfPaper = ({ date, kind }: ExamPaper, parts: readonly Part[]) =>
  kind === "exam" ? (examSittings(parts).find((s) => s.date === date)?.grades ?? null) : null;

export const papersOfPart = (papers: readonly ExamPaper[], part: Part) =>
  isExam(part) ? papers.filter(({ kind }) => kind === "exam") : [];

export const hostsOf = (papers: readonly ExamPaper[]) => [
  ...new Set(papers.map((paper) => new URL(linkOf(paper)).host.replace(/^www\./, ""))),
];
