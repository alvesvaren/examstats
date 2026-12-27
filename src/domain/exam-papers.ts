import { z } from "zod";
import { DAY_MS, isExam, type Part } from "./course-stats.ts";
import { attemptsOf } from "./grades.ts";

/** Links come from other sites, so only web addresses pass. */
const webUrl = z.url({ protocol: /^https?$/ });

/** A day, or only the month or year when the source knows no more. */
const paperDate = z.union([z.iso.date(), z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)]);

/** What a paper can link to. */
export const PAPER_LINKS = ["paper", "solution"] as const;
type PaperLink = (typeof PAPER_LINKS)[number];

/** The kinds of real papers, which were given on a day. */
export const REAL_KINDS = ["exam", "quiz"] as const;
/** The kinds of papers that teachers write for practice, which nobody has sat. */
export const MOCK_KINDS = ["mock-exam", "mock-quiz"] as const;
export type RealKind = (typeof REAL_KINDS)[number];
export type MockKind = (typeof MOCK_KINDS)[number];

export const examPaperSchema = z.object({
  /** Null when the source does not say when the exam was. A mock has the year it was written for, and its day only when the course has others like it from that year. */
  date: paperDate.nullable(),
  /** The other day that a name such as "180820" can mean, or one with two years. It counts when only that day had an exam. */
  otherDate: z.iso.date().optional(),
  /** A quiz is a "dugga", a smaller test during the course. */
  kind: z.enum([...REAL_KINDS, ...MOCK_KINDS]),
  /** Tells exams of the same day apart, such as "FM" and "EM" for a morning and an afternoon. The number of a mock, such as "1" or "2A". */
  variant: z.string().optional(),
  /**
   * Which of its year's exams it is, the first being the regular one, when the source says only that. `date` is then a
   * year, or the first year of a study year.
   */
  sitting: z.object({ number: z.int().min(1), isStudyYear: z.boolean() }).optional(),
  /** Null when the source has only the solutions. They often repeat the problems. */
  paper: webUrl.nullable(),
  /** The same address as `paper` when the solutions are in the same file, and null when the source has none. */
  solution: webUrl.nullable(),
  /** The links that open only for those who sign in. Canvas can also ask that they are in the course. */
  needsLogin: z.array(z.enum(PAPER_LINKS)).optional(),
});

/** The committed file that `pnpm exams` writes and `pnpm snapshot` reads. It holds links only, never the papers. */
export const examPapersFileSchema = z.object({
  /** By course code, then by date, with those without a date first. */
  papers: z.array(examPaperSchema.extend({ code: z.string(), source: z.string() })),
});

export type ExamPaper = z.infer<typeof examPaperSchema>;
export type ExamPapersFile = z.infer<typeof examPapersFileSchema>;
export type SourcedPaper = ExamPapersFile["papers"][number];

/** Whether something is a mock, by its kind. */
export const isMock = <T extends { kind: RealKind | MockKind }>(one: T): one is T & { kind: MockKind } =>
  one.kind === "mock-exam" || one.kind === "mock-quiz";

/** The lists that the course page shows a course's papers in, one at a time. Mock exams and mock quizzes share one. */
export const PAPER_LISTS = [...REAL_KINDS, "mock"] as const;
export type PaperList = (typeof PAPER_LISTS)[number];
export const listOf = ({ kind }: ExamPaper): PaperList => (kind === "exam" || kind === "quiz" ? kind : "mock");

/** The committed file of exams that several courses sat together, as their first pages say. Sites mostly list each under one course. */
export const sharedExamsFileSchema = z.object({
  exams: z.array(z.object({ date: z.iso.date(), codes: z.array(z.string()).min(2) })),
});
export type SharedExamsFile = z.infer<typeof sharedExamsFileSchema>;

/**
 * The papers by course code, where a shared exam that any of its courses has comes after what each course has of its own.
 * A shared exam also gives its day to a paper with only its month, when that month has no other shared exam.
 */
export function papersByCourse(sourced: readonly SourcedPaper[], shared: SharedExamsFile["exams"]): Map<string, SourcedPaper[]> {
  const days = Map.groupBy(
    shared.flatMap(({ date, codes }) => codes.map((code) => ({ month: `${code} ${date.slice(0, MONTH_LENGTH)}`, date }))),
    ({ month }) => month,
  );
  const dayOf = ({ code, date, kind }: SourcedPaper) => {
    const [only, ...others] = days.get(`${code} ${date}`) ?? [];
    return kind === "exam" && others.length === 0 ? only?.date : undefined;
  };
  const papers = sourced.map((paper) => ({ ...paper, date: dayOf(paper) ?? paper.date }));
  const byCode = Map.groupBy(papers, ({ code }) => code);
  const borrowed = shared.flatMap(({ date, codes }) => {
    const ofDay = codes.flatMap((code) => (byCode.get(code) ?? []).filter((paper) => paper.date === date && paper.kind === "exam"));
    return codes.flatMap((code) => ofDay.filter((paper) => paper.code !== code).map((paper) => ({ ...paper, code })));
  });
  // Its own page can link to a borrowed exam too, and know only its year.
  const links = new Set(borrowed.map((paper) => `${paper.code} ${linkOf(paper)}`));
  const own = papers.filter((paper) => paper.date?.length === FULL_DATE_LENGTH || !links.has(`${paper.code} ${linkOf(paper)}`));
  return Map.groupBy([...own, ...borrowed], ({ code }) => code);
}

/** The link that a paper always has. */
export const linkOf = ({ paper, solution }: ExamPaper) => paper ?? solution ?? "";

const CANVAS_FILE = /^https:\/\/canvas\.(chalmers|gu)\.se\/courses\/\d+\/files\/\d+$/;
const GITHUB_PDF = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/(.+\.pdf)$/i;

/**
 * The direct file address for `url` when its host wraps PDFs in a viewer page, or `url` itself.
 * Google Drive stays on `/view`, since its archives also hold Google Docs that `/uc?export=download` rejects.
 */
export function directPaperUrl(url: string): string {
  if (CANVAS_FILE.test(url)) return `${url}/download?download_frd=1`;
  const github = GITHUB_PDF.exec(url);
  if (github) return `https://github.com/${github[1]}/raw/${github[2]}`;
  const parsed = new URL(url);
  if (parsed.host === "www.dropbox.com" && parsed.pathname.toLowerCase().endsWith(".pdf")) {
    parsed.searchParams.delete("dl");
    parsed.searchParams.set("raw", "1");
    return parsed.href;
  }
  return url;
}

/** The length of a date with its day, such as "2026-01-15". */
const FULL_DATE_LENGTH = 10;
/** The length of a date without its day, such as "2026-01". */
const MONTH_LENGTH = 7;
const YEAR_LENGTH = 4;

const has = ({ paper, solution }: ExamPaper) => Number(paper !== null) + Number(solution !== null);

const examSittings = (parts: readonly Part[]) => parts.filter(isExam).flatMap((part) => part.sittings);

const yearAfter = (date: string) => `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;

/** A re-exam is less than this many days after its regular exam, and the next year's regular exam is not. */
const RE_EXAM_DAYS = 330;
/** A regular exam has at least this many students and this share of the usual number, or its results are likely missing. */
const MIN_REGULAR = 10;
const MIN_REGULAR_SHARE = 0.5;
/** Two exams of about the same size closer than this are not a regular exam and its re-exam. */
const MIN_DAYS_APART = 60;
/** A first re-exam later than usual by more than this is more likely the second. */
const MAX_DAYS_LATE = 90;
/** The regular exam and two re-exams. With more, some days are of other exams or of results that came late. */
const MAX_SITTINGS = 3;

interface ExamDay {
  date: string;
  students: number;
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const monthOf = ({ date }: ExamDay) => Number(date.slice(5, 7));
const middleOf = (numbers: readonly number[]) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;
const largestOf = (days: readonly ExamDay[]) => days.toSorted((a, b) => b.students - a.students)[0];

/** The days of a course's exams in order, with the usual month and number of students of its regular exam, the largest of each year, and the usual wait for the next. */
function examDays(parts: readonly Part[]) {
  const days = [...Map.groupBy(examSittings(parts), ({ date }) => date)]
    .map(([date, same]) => ({ date, students: same.reduce((sum, { grades }) => sum + attemptsOf(grades), 0) }))
    .toSorted((a, b) => a.date.localeCompare(b.date));
  const regulars = [...Map.groupBy(days, ({ date }) => date.slice(0, 4)).values()].flatMap((year) => largestOf(year) ?? []);
  const [month = []] = [...Map.groupBy(regulars, monthOf).values()].toSorted((a, b) => b.length - a.length);
  /** How long after each regular exam the next exam was. */
  const waits = regulars.flatMap((regular) => {
    const next = days.find(({ date }) => daysBetween(regular.date, date) >= MIN_DAYS_APART);
    return next && daysBetween(regular.date, next.date) < RE_EXAM_DAYS ? [daysBetween(regular.date, next.date)] : [];
  });
  return {
    days,
    usualWait: middleOf(waits),
    usualMonth: month[0] && monthOf(month[0]),
    usualStudents: middleOf(regulars.map(({ students }) => students)),
  };
}

type ExamDaysInfo = ReturnType<typeof examDays>;

/**
 * `paper` with the day that the results have for the exam of its number in its year, or else with the year that the exam
 * must have been in. Null when that would be a guess. Teachers write a study year as "2023" or "2023/2024", and only the
 * month of the regular exam tells what either means.
 */
function onDayOfSitting({ sitting, ...paper }: ExamPaper, info: ExamDaysInfo | undefined): ExamPaper | null {
  if (!sitting || !paper.date || !info) return paper;
  const { number, isStudyYear } = sitting;
  const { days, usualMonth, usualStudents, usualWait } = info;
  const next = yearAfter(paper.date);
  if (!usualMonth) return number === 1 && !isStudyYear ? paper : null;
  const isAutumn = usualMonth > 7;
  const isWinter = usualMonth <= 2 || usualMonth === 12;
  if (isStudyYear ? !isAutumn && !isWinter : isWinter) return null;

  const [from, to] = isStudyYear ? [`${paper.date}-07`, `${next}-07`] : [paper.date, next];
  const regular = largestOf(days.filter(({ date }) => date >= from && date < to));
  if (regular && regular.students >= Math.max(MIN_REGULAR, usualStudents * MIN_REGULAR_SHARE)) {
    const near = days.filter(({ date }) => Math.abs(daysBetween(regular.date, date)) < MIN_DAYS_APART);
    const sameYear = days.filter(({ date }) => date >= regular.date && daysBetween(regular.date, date) < RE_EXAM_DAYS);
    const day = near.length === 1 && sameYear.length <= MAX_SITTINGS ? sameYear[number - 1] : undefined;
    // The results can lack the first re-exam, and then the second one comes next.
    const isLate = day && number === 2 && sameYear.length < MAX_SITTINGS && daysBetween(regular.date, day.date) > usualWait + MAX_DAYS_LATE;
    const { variant, ...single } = paper;
    const part = variant?.split(" ")[1];
    if (day && !isLate) return { ...single, ...(part && { variant: part }), date: day.date };
  }
  if (isAutumn && usualMonth < 12) return { ...paper, date: number === 1 ? paper.date : next };
  if (isStudyYear) return { ...paper, date: next };
  // The second re-exam of an exam in May can be in January.
  return number < MAX_SITTINGS || usualMonth < 5 ? paper : null;
}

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

/** One paper of those of the `same` exam. */
function merged(same: readonly ExamPaper[]): ExamPaper {
  const complete = same.find((paper) => has(paper) === 2 && !paper.needsLogin);
  if (complete) return complete;
  const sourceOf = (link: PaperLink) => {
    const linked = same.filter((paper) => paper[link]);
    return linked.find((paper) => !paper.needsLogin?.includes(link)) ?? linked[0];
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

const withDirectUrls = (paper: ExamPaper): ExamPaper => ({
  ...paper,
  paper: paper.paper === null ? null : directPaperUrl(paper.paper),
  solution: paper.solution === null ? null : directPaperUrl(paper.solution),
});

/** A paper of one course, with the source that has it. */
type OwnPaper = Omit<SourcedPaper, "code">;

/** Whether `mock` has a number but no year, and one other source has the only mock with its number that has a year. */
function isDatedElsewhere({ date, kind, variant, source }: OwnPaper, mocks: readonly OwnPaper[]): boolean {
  if (date !== null || !variant) return false;
  const [dated, ...others] = mocks.filter((other) => other.date !== null && other.kind === kind && other.variant === variant);
  return dated !== undefined && others.length === 0 && dated.source !== source;
}

/**
 * One of each mock among `papers`: the first with both the paper and solutions, best without a login. Teachers reuse the
 * numbers for new mocks, so the solutions of one source never go with the paper of another, and all stay when a source has
 * several with the same number and date.
 */
const mocksOf = (papers: readonly OwnPaper[]): OwnPaper[] =>
  [...Map.groupBy(papers, ({ date, kind, variant = "" }) => `${date} ${kind} ${variant}`).values()]
    .flatMap((same) => {
      if (new Set(same.map(({ source }) => source)).size < same.length) return same;
      const complete = same.filter((paper) => has(paper) === PAPER_LINKS.length);
      return complete.find((paper) => !paper.needsLogin) ?? complete[0] ?? same[0] ?? [];
    })
    .filter((mock, _, all) => !isDatedElsewhere(mock, all))
    .toSorted(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        yearOf(b).localeCompare(yearOf(a)) ||
        (a.variant ?? "").localeCompare(b.variant ?? "", "sv", { numeric: true }) ||
        (b.date ?? "").localeCompare(a.date ?? ""),
    );

const yearOf = ({ date }: OwnPaper) => date?.slice(0, YEAR_LENGTH) ?? "";

/**
 * A course's papers. Its exams and quizzes come first, newest first and those without a date last, with one per exam. When
 * sources share an exam, the first one with both the paper and solutions wins. When none has both, each link comes from the
 * first that has it. A link that needs a login only shows when no source has an open one. Its mocks come after, by kind,
 * year and number.
 */
export function papersOf(papers: readonly OwnPaper[], parts: readonly Part[]): ExamPaper[] {
  // The year of a mock says nothing of the days of the exams.
  const { mock = [], real = [] } = Object.groupBy(papers, (paper) => (isMock(paper) ? "mock" : "real"));
  const exams = realPapersOf(real.map(withoutSource), parts);
  // Teachers also hand out a real exam as an example.
  const links = new Set(real.map(linkOf));
  return [...exams, ...mocksOf(mock.filter((paper) => !links.has(linkOf(paper)))).map(withoutSource)].map(withDirectUrls);
}

const withoutSource = ({ source: _, ...paper }: OwnPaper): ExamPaper => paper;

function realPapersOf(papers: readonly ExamPaper[], parts: readonly Part[]): ExamPaper[] {
  const info = papers.some((paper) => paper.sitting && paper.date) ? examDays(parts) : undefined;
  return byExam(
    withDays(
      papers.flatMap((paper) => onDayOfSitting(paper, info) ?? []),
      parts,
    ),
    parts,
  )
    .map(merged)
    .toSorted((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.kind.localeCompare(b.kind));
}

/**
 * The grades of the exam a paper was given at, or null when the results have no exam that day. Labs and hand-ins
 * sometimes get their results on the day of an exam, so only exam parts count.
 */
export function gradesOfPaper({ date, kind }: ExamPaper, parts: readonly Part[]) {
  if (kind !== "exam") return null;
  return examSittings(parts).find((sitting) => sitting.date === date)?.grades ?? null;
}

/** The papers of `part`'s exams. Labs and hand-ins have none, even when their results are from the day of an exam. */
export const papersOfPart = (papers: readonly ExamPaper[], part: Part) =>
  isExam(part) ? papers.filter(({ kind }) => kind === "exam") : [];
