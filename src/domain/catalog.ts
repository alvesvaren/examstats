import {
  isOtherQuestion,
  meanAnswer,
  OTHER_QUESTIONS,
  QUESTIONS,
  type OtherQuestion,
  type Question,
  type TrendPoint,
} from "./evaluation.ts";
import { averageGradeOf, passRateOf } from "./grades.ts";
import { byName, inLanguage, normalize, words, type InLanguage, type Language } from "./names.ts";
import type { StudyPeriod, UpcomingMasters } from "./programme-plans.ts";
import type { CourseSummary, NewCourse, Snapshot } from "./snapshot.ts";

export const SORT_KEYS = [
  "name",
  "programme",
  "attemptsPerYear",
  "passRate",
  "trend",
  "averageGrade",
  "rating",
  "lastResult",
  ...OTHER_QUESTIONS,
] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

/** Text starts A–Z and workload starts lightest, since 5 is too high. */
const ASCENDING_SORTS: readonly SortKey[] = ["name", "programme", "workload"];
export const flip = (dir: SortDir): SortDir => (dir === "asc" ? "desc" : "asc");
export const defaultSortDir = (key: SortKey): SortDir => (ASCENDING_SORTS.includes(key) ? "asc" : "desc");
export const surveySortKey = (question: Question): "rating" | OtherQuestion => (question === "overall" ? "rating" : question);

/** Survey question shown in the survey column: the sorted one, else the picked one, else overall impression. */
export const surveyColumn = (sort: SortKey, picked: OtherQuestion | undefined): Question =>
  isOtherQuestion(sort) ? sort : sort === "rating" ? "overall" : (picked ?? "overall");

export const LARGE_COURSE_ATTEMPTS = 50;
export const TREND_BASELINE_YEARS = 3;
const MIN_PROGRAMME_QUERY = 2;
const MIN_EXAMINER_QUERY = 3;

const searchParts = (query: string) =>
  query
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);

const matchesWords = (text: string, searches: readonly string[][]) =>
  searches.some((terms) => terms.length > 0 && terms.every((t) => text.includes(t)));

/** Last year's rating minus the mean of up to {@link TREND_BASELINE_YEARS} years before it, or null without history. */
export function trendDelta(trend: readonly TrendPoint[]): number | null {
  const last = trend.at(-1);
  const before = trend.slice(-1 - TREND_BASELINE_YEARS, -1);
  return last && before.length ? last[1] - before.reduce((sum, [, rating]) => sum + rating, 0) / before.length : null;
}

/** Precomputes display names, scores and search text once when the snapshot loads. */
export function toCatalogCourse(summary: CourseSummary, language: Language = "en") {
  const course = inLanguage(summary, language);
  const scores: Partial<Record<Question, number>> = Object.fromEntries(
    QUESTIONS.flatMap((q) => {
      const mean = meanAnswer(course.surveyAnswers[q] ?? []);
      return mean === null ? [] : [[q, mean]];
    }),
  );
  return {
    ...course,
    passRate: passRateOf(course.recentGrades),
    averageGrade: averageGradeOf(course.recentGrades),
    trendDelta: trendDelta(course.trend),
    scores,
    rating: scores.overall ?? null,
    searchText: normalize(`${course.code} ${course.name} ${course.otherName} ${course.programme ?? ""} ${course.examiners.join(" ")}`),
  };
}
export type CatalogCourse = ReturnType<typeof toCatalogCourse>;

function toCatalogNewCourse(course: NewCourse, language: Language, upcoming: UpcomingMasters | null) {
  const named = inLanguage(course, language);
  return {
    ...named,
    programme: null,
    courseList: course.masters.map((code) => upcoming?.masters[code]?.courseList).find(Boolean) ?? null,
    searchText: normalize(
      `${course.code ?? ""} ${named.name} ${named.otherName} ${course.masters.join(" ")} ${course.examiners.join(" ")}`,
    ),
  };
}
export type CatalogNewCourse = ReturnType<typeof toCatalogNewCourse>;

export function toCatalog(snapshot: Snapshot, language: Language) {
  const withResults = new Set(snapshot.courses.map((c) => c.programme));
  const programmes = Object.entries(snapshot.programmes).map(([code, named]) => [code, inLanguage(named, language)] as const);
  const courses = snapshot.courses.map((course) => toCatalogCourse(course, language));
  const examiners = [
    ...Map.groupBy(
      [...snapshot.courses, ...snapshot.newCourses].flatMap((c) => c.examiners),
      (name) => name,
    ),
  ]
    .map(([name, rounds]) => ({ name, courses: rounds.length }))
    .toSorted(byName);
  return {
    ...snapshot,
    courses,
    newCourses: snapshot.newCourses.map((course) => toCatalogNewCourse(course, language, snapshot.plans.upcomingMasters)),
    byCode: new Map(courses.map((course) => [course.code, course])),
    programmes: Object.fromEntries(programmes),
    listedProgrammes: Object.fromEntries(programmes.filter(([code]) => withResults.has(code))),
    examiners,
  };
}
export type Catalog = ReturnType<typeof toCatalog>;

export const periodsThisYear = ({ byCode, newCourses }: Pick<Catalog, "byCode" | "newCourses">, code: string) =>
  byCode.get(code)?.periods ?? newCourses.find((course) => course.code === code)?.periods ?? [];

export const sortValueOf = (course: CatalogCourse, key: SortKey): number | string | null =>
  isOtherQuestion(key)
    ? (course.scores[key] ?? null)
    : key === "attemptsPerYear"
      ? course.attemptsPerYear || null
      : key === "trend"
        ? course.trendDelta
        : course[key];

/** Orders two sort values in `dir`, keeping nulls last either way. */
export function compareSortValues(x: number | string | null, y: number | string | null, dir: SortDir) {
  if (x === null || y === null) return Number(x === null) - Number(y === null);
  return (dir === "asc" ? 1 : -1) * (typeof x === "string" ? x.localeCompare(String(y), "sv") : x - Number(y));
}

type Filterable = Pick<CatalogCourse, "programme" | "examiners" | "periods" | "searchText"> &
  Partial<Pick<CatalogCourse, "attemptsPerYear">>;

interface CourseQuery {
  q?: string;
  programme?: string;
  examiner?: string;
  periods?: readonly StudyPeriod[];
  large?: boolean;
  sort?: SortKey;
  dir?: SortDir;
}

export const inScope = (
  course: Pick<Filterable, "programme" | "examiners">,
  { programme, examiner }: Pick<CourseQuery, "programme" | "examiner">,
) => (!programme || course.programme === programme) && (!examiner || course.examiners.includes(examiner));

function filterAndBoost<C extends Filterable & { code: string | null }>(
  rows: readonly C[],
  query: CourseQuery,
  compare: (a: C, b: C) => number,
) {
  const { q = "", programme, examiner, periods = [], large = false } = query;
  const minAttempts = large ? LARGE_COURSE_ATTEMPTS : 0;
  const parts = searchParts(q);
  const searches = parts.map(words);
  const exact = new Set(parts.map((part) => part.toLowerCase()));
  const isExact = (c: C) => exact.has(c.code?.toLowerCase() ?? "");
  return rows
    .filter(
      (c) =>
        inScope(c, { programme, examiner }) &&
        (c.attemptsPerYear ?? 0) >= minAttempts &&
        (!periods.length || c.periods.some((p) => periods.includes(p))) &&
        (!searches.length || matchesWords(c.searchText, searches)),
    )
    .toSorted((a, b) => Number(isExact(b)) - Number(isExact(a)) || compare(a, b));
}

/** Filters and sorts courses with results, breaking ties by size and hoisting exact code matches first. */
export function queryCourses(courses: readonly CatalogCourse[], query: CourseQuery) {
  const { sort = "attemptsPerYear", dir = "desc" } = query;
  const rows = filterAndBoost(
    courses,
    query,
    (a, b) => compareSortValues(sortValueOf(a, sort), sortValueOf(b, sort), dir) || b.attemptsPerYear - a.attemptsPerYear,
  );
  return { active: rows.filter((c) => !c.ended), ended: rows.filter((c) => c.ended) };
}

export const queryNewCourses = (courses: readonly CatalogNewCourse[], query: CourseQuery) => filterAndBoost(courses, query, byName);

/** Exact course or programme code match opened by Enter in the search field. */
export function exactMatch(
  { byCode, listedProgrammes }: Pick<Catalog, "byCode" | "listedProgrammes">,
  query: string,
): { course: string } | { programme: string } | undefined {
  const code = query.trim().toUpperCase();
  return byCode.has(code) ? { course: code } : code in listedProgrammes ? { programme: code } : undefined;
}

export function matchProgrammes(programmes: Readonly<Record<string, InLanguage>>, query: string, limit = 4) {
  const parts = searchParts(query)
    .map(normalize)
    .filter((part) => part.length >= MIN_PROGRAMME_QUERY);
  if (!parts.length) return [];
  return Object.entries(programmes)
    .filter(([code, { name, otherName }]) =>
      parts.some((part) => normalize(code).startsWith(part) || normalize(`${name} ${otherName}`).includes(part)),
    )
    .slice(0, limit)
    .map(([code, { name }]) => ({ code, name }));
}

export function matchExaminers(examiners: readonly Catalog["examiners"][number][], query: string, limit = 4) {
  const searches = searchParts(query)
    .filter((part) => normalize(part).length >= MIN_EXAMINER_QUERY)
    .map(words);
  return searches.length ? examiners.filter(({ name }) => matchesWords(normalize(name), searches)).slice(0, limit) : [];
}

export const examinerNamed = (course: Pick<CatalogCourse, "examiners">, query: string) => {
  const searches = searchParts(query).map(words);
  return course.examiners.find((name) => matchesWords(normalize(name), searches));
};
