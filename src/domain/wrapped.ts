/**
 * What the wrapped page asks about: one calendar year of exam results at Chalmers, as two papers of five questions.
 * The build works it all out from `data/`, so the page only draws it.
 */
import { z } from "zod";
import { isExam, type ResultsFile } from "./course-stats.ts";
import type { SourcedPaper } from "./exam-papers.ts";
import { attemptsOf, gradeCountsSchema, passesOf, passRateOf, sumCounts, type GradeCounts } from "./grades.ts";
import { namedSchema, nameOf, type NamesFile } from "./names.ts";
import { academicYearOf, allCourses, COMPULSORY, type ProgrammePlansFile } from "./programme-plans.ts";

/** The year the page is about. */
export const WRAPPED_YEAR = 2026;

/** The first year stats.ftek.se has every month of. */
const FIRST_FULL_YEAR = 2011;
/** Results an exam needs before it can be the toughest or the kindest one. */
export const LARGE_EXAM = 100;
/** Results a day needs before it can be the worst one. */
export const LARGE_DAY = 300;
/** Results a month needs for its pass rate to mean something. July has a handful. */
const LARGE_MONTH = 100;
/** Results a course needs over the year to be in a duel. */
const DUEL_ATTEMPTS = 50;
/** How far apart the fail rates of a duel's courses are at least. Closer ones are a coin toss. */
const DUEL_GAP = 0.08;
/** Questions 4a and 4b. Question 4c is the same for every programme. */
export const DUELS_PER_PAPER = 2;
/** The months of Chalmers' re-exam periods after the winter one, which shares January with ordinary exams. */
const RE_EXAM_MONTHS = ["04", "08"];

const count = z.int().nonnegative();
const courseSchema = namedSchema.extend({ code: z.string() });

const examSchema = z.object({
  course: courseSchema,
  date: z.iso.date(),
  grades: gradeCountsSchema,
  /** Whether the course page links to the exam or its solutions. */
  hasPaper: z.boolean(),
});

const daySchema = z.object({
  date: z.iso.date(),
  exams: count,
  attempts: count,
  passes: count,
  /** The course with the most results that day. */
  largest: courseSchema,
});

const curveSchema = z.array(z.object({ at: z.string(), passRate: z.number() })).min(2);

const duelCourseSchema = courseSchema.extend({ grades: gradeCountsSchema });
const duelsSchema = z.array(z.tuple([duelCourseSchema, duelCourseSchema])).length(DUELS_PER_PAPER);
const duelSetSchema = z.object({ regular: duelsSchema, reExam: duelsSchema });

export const wrappedSchema = z.object({
  year: z.int(),
  /** The day of the newest result. */
  through: z.iso.date(),
  exams: count,
  grades: gradeCountsSchema,
  /** Every day with results, in order. */
  days: z.array(daySchema),
  regular: z.object({
    /** The large exam with the lowest pass rate. */
    toughest: examSchema,
    busiestDay: z.iso.date(),
    /** The large exam that most clearly splits into fails and fives. */
    split: examSchema,
    /** Exams with at least `LARGE_EXAM` results, exams with one, and how many of those one passed. */
    sizes: z.object({ large: count, single: count, singlePassed: count }),
    /** Pass rate of each full year, by year. */
    curve: curveSchema,
  }),
  reExam: z.object({
    /** The large exam where the largest share got a 5. */
    kindest: examSchema,
    worstDay: z.iso.date(),
    /** The large exam with the smallest share of threes among those that someone failed. */
    withoutThrees: examSchema,
    january: z.object({ exams: count, attempts: count }),
    august: z.object({ exams: count, attempts: count, passes: count }),
    /** Pass rate of each month with enough results, by month, such as "2026-01". */
    curve: curveSchema,
  }),
  /** Course duels over all of Chalmers. */
  duels: duelSetSchema,
  /**
   * Course duels between a programme's own compulsory courses, for each programme with enough of them for one paper.
   * When it has too few for the re-exam as well, that one takes its duels from all of Chalmers.
   */
  programmes: z.array(courseSchema.extend({ duels: duelSetSchema, reExamIsOwn: z.boolean() })),
});

export type Wrapped = z.infer<typeof wrappedSchema>;
export type WrappedExam = z.infer<typeof examSchema>;
export type WrappedDay = z.infer<typeof daySchema>;
export type CurvePoint = Wrapped["regular"]["curve"][number];
export type DuelCourse = z.infer<typeof duelCourseSchema>;
type DuelSet = z.infer<typeof duelSetSchema>;

const failRate = (grades: GradeCounts) => 1 - (passRateOf(grades) ?? 0);

/** The item with the highest score, the first of those that tie, or undefined for an empty list. */
function highest<T>(items: readonly T[], score: (item: T) => number): T | undefined {
  return items.reduce<{ item: T; score: number } | undefined>((best, item) => {
    const value = score(item);
    return best && best.score >= value ? best : { item, score: value };
  }, undefined)?.item;
}

/** The items by a part of their date, such as its month, in order. */
const byDate = <T extends { date: string }>(items: readonly T[], length: number) =>
  [...Map.groupBy(items, ({ date }) => date.slice(0, length))].toSorted(([a], [b]) => a.localeCompare(b));

/**
 * Pairs the largest course left with the next largest whose fail rate is clearly different, until there are `limit`
 * pairs. No course is in two pairs. Within a pair the courses come by code, so their order gives nothing away.
 */
function pairUp(courses: readonly DuelCourse[], limit: number): [DuelCourse, DuelCourse][] {
  const pairs: [DuelCourse, DuelCourse][] = [];
  const left = courses.toSorted((a, b) => attemptsOf(b.grades) - attemptsOf(a.grades) || a.code.localeCompare(b.code));
  while (pairs.length < limit) {
    const first = left.shift();
    if (!first) break;
    const rival = left.findIndex(({ grades }) => Math.abs(failRate(grades) - failRate(first.grades)) >= DUEL_GAP);
    const [second] = rival < 0 ? [] : left.splice(rival, 1);
    if (second) pairs.push(first.code < second.code ? [first, second] : [second, first]);
  }
  return pairs;
}

/** The two months of a year's curve with the lowest pass rates, in order, and whether both are months of re-exams. */
export function dipsOf(curve: readonly CurvePoint[]) {
  const dips = curve
    .toSorted((a, b) => a.passRate - b.passRate)
    .slice(0, 2)
    .toSorted((a, b) => a.at.localeCompare(b.at));
  return { dips, areReExams: dips.every(({ at }) => RE_EXAM_MONTHS.includes(at.slice("2026-".length))) };
}

export interface WrappedInputs {
  results: ResultsFile;
  plans: Pick<ProgrammePlansFile, "programmes">;
  names: NamesFile;
  papersByCourse: ReadonlyMap<string, readonly Pick<SourcedPaper, "date" | "kind">[]>;
}

/** The year's two papers, or null when `data/` has too little of the year to ask every question. */
export function wrappedOf({ results, plans, names, papersByCourse }: WrappedInputs, year: number): Wrapped | null {
  const courseNames = new Map(names.courses.map(({ code, ...named }) => [code, named]));
  const everyExam: WrappedExam[] = results.courses.flatMap(({ code, name, parts }) => {
    const course = { code, ...nameOf(courseNames.get(code), name) };
    const papers = (papersByCourse.get(code) ?? []).filter(({ kind }) => kind === "exam");
    const paperDates = new Set(papers.map(({ date }) => date));
    return parts
      .filter(isExam)
      .flatMap(({ sittings }) => sittings.map(({ date, grades }) => ({ course, date, grades, hasPaper: paperDates.has(date) })));
  });
  const exams = everyExam.filter(({ date }) => date.startsWith(`${year}-`));
  const attemptsIn = (list: readonly WrappedExam[]) => attemptsOf(sumCounts(list.map(({ grades }) => grades)));
  const passesIn = (list: readonly WrappedExam[]) => passesOf(sumCounts(list.map(({ grades }) => grades)));

  const days: WrappedDay[] = byDate(exams, "2026-01-01".length).map(([date, held]) => ({
    date,
    exams: held.length,
    attempts: attemptsIn(held),
    passes: passesIn(held),
    largest: highest(held, ({ grades }) => attemptsOf(grades))!.course,
  }));

  const large = exams.filter(({ grades }) => attemptsOf(grades) >= LARGE_EXAM);
  // Some exams only grade pass or fail, which leaves no 3, 4 and 5 to ask about.
  const graded = large.filter(({ grades }) => grades["3"] + grades["4"] + grades["5"] > 0);
  const share = ({ grades }: WrappedExam, of: number) => of / attemptsOf(grades);
  const toughest = highest(graded, ({ grades }) => failRate(grades));
  const split = highest(graded, (e) => share(e, Math.min(e.grades.U, e.grades["5"]) - e.grades["3"] - e.grades["4"]));
  const kindest = highest(graded, (e) => share(e, e.grades["5"]));
  const withoutThrees = highest(
    graded.filter(({ grades }) => grades.U > 0),
    (e) => -share(e, e.grades["3"]),
  );
  const busiest = highest(days, ({ attempts }) => attempts);
  const worst = highest(
    days.filter(({ attempts }) => attempts >= LARGE_DAY),
    ({ attempts, passes }) => 1 - passes / attempts,
  );
  const singles = exams.filter(({ grades }) => attemptsOf(grades) === 1);

  const curveOf = (groups: readonly (readonly [string, readonly WrappedExam[]])[]) =>
    groups.map(([at, held]) => ({ at, passRate: passesIn(held) / attemptsIn(held) }));
  const years = byDate(everyExam, "2026".length).filter(([at]) => Number(at) >= FIRST_FULL_YEAR && Number(at) <= year);
  const months = byDate(exams, "2026-01".length);
  const inMonth = (month: string) => months.find(([at]) => at === `${year}-${month}`)?.[1] ?? [];
  const largeMonths = months.filter(([, held]) => attemptsIn(held) >= LARGE_MONTH);

  const duelists: DuelCourse[] = [...Map.groupBy(exams, ({ course }) => course.code).values()]
    .map((held) => ({ ...held[0]!.course, grades: sumCounts(held.map(({ grades }) => grades)) }))
    .filter(({ grades }) => attemptsOf(grades) >= DUEL_ATTEMPTS);
  const toDuelSet = (pairs: readonly [DuelCourse, DuelCourse][]): DuelSet | null =>
    pairs.length < 2 * DUELS_PER_PAPER
      ? null
      : { regular: pairs.slice(0, DUELS_PER_PAPER), reExam: pairs.slice(DUELS_PER_PAPER, 2 * DUELS_PER_PAPER) };
  const duels = toDuelSet(pairUp(duelists, 2 * DUELS_PER_PAPER));

  if (!toughest || !split || !kindest || !withoutThrees || !busiest || !worst || !duels || years.length < 2 || largeMonths.length < 2)
    return null;

  // The calendar year spans two academic years, and a programme's plan can change between them.
  const planYears = [academicYearOf(year - 1), academicYearOf(year)];
  const currentPlans = plans.programmes.filter(({ academicYear }) => planYears.includes(academicYear));
  const programmes = [...Map.groupBy(currentPlans, ({ code }) => code)].flatMap(([code, dated]) => {
    const compulsory = new Set(
      dated
        .flatMap(allCourses)
        .filter(({ rule, track }) => rule === COMPULSORY && track === null)
        .map((c) => c.code),
    );
    const own = pairUp(
      duelists.filter((course) => compulsory.has(course.code)),
      2 * DUELS_PER_PAPER,
    );
    if (own.length < DUELS_PER_PAPER) return [];
    const reExamIsOwn = own.length === 2 * DUELS_PER_PAPER;
    const kept = reExamIsOwn ? own : own.slice(0, DUELS_PER_PAPER);
    const taken = new Set(kept.flat().map((course) => course.code));
    const others = pairUp(
      duelists.filter((course) => !taken.has(course.code)),
      DUELS_PER_PAPER,
    );
    const set = toDuelSet([...kept, ...others]);
    return set ? [{ code, ...nameOf(names.programmes[code], dated.at(-1)!.name), duels: set, reExamIsOwn }] : [];
  });

  return {
    year,
    through: days.at(-1)!.date,
    exams: exams.length,
    grades: sumCounts(exams.map(({ grades }) => grades)),
    days,
    regular: {
      toughest,
      busiestDay: busiest.date,
      split,
      sizes: {
        large: large.length,
        single: singles.length,
        singlePassed: passesIn(singles),
      },
      curve: curveOf(years),
    },
    reExam: {
      kindest,
      worstDay: worst.date,
      withoutThrees,
      january: { exams: inMonth("01").length, attempts: attemptsIn(inMonth("01")) },
      august: { exams: inMonth("08").length, attempts: attemptsIn(inMonth("08")), passes: passesIn(inMonth("08")) },
      curve: curveOf(largeMonths),
    },
    duels,
    programmes: programmes.toSorted((a, b) => a.code.localeCompare(b.code)),
  };
}
