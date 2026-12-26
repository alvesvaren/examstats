/** Shared fixture builders for domain and snapshot tests. */
import { toCatalogCourse } from "./catalog.ts";
import type { EvaluationRound } from "./evaluation.ts";
import { emptyCounts, type GradeCounts } from "./grades.ts";
import type { DatedPlan, PlanCourse, ProgrammePlan } from "./programme-plans.ts";
import type { CourseSummary } from "./snapshot.ts";

export const grades = (partial: Partial<GradeCounts> = {}): GradeCounts => ({ ...emptyCounts(), ...partial });

/** A 7.5 credit elective plan entry in LP1, splitting credits evenly across overridden study periods. */
export function planCourse(code: string, overrides: Partial<PlanCourse> = {}): PlanCourse {
  const credits = overrides.credits ?? 7.5;
  const periods: PlanCourse["periods"] = overrides.periods ?? ["LP1"];
  return {
    code,
    name: `${code} name`,
    credits,
    periods,
    periodCredits: periods.map(() => credits / periods.length),
    rule: "V",
    track: null,
    block: null,
    choices: [],
    themes: [],
    examiners: [],
    modules: [],
    seats: null,
    ...overrides,
  };
}

type PlanYears = ProgrammePlan["years"] | Readonly<Record<number, PlanCourse[]>>;

const toYears = (years: PlanYears): ProgrammePlan["years"] =>
  Array.isArray(years) ? years : Object.entries(years).map(([year, courses]) => ({ year: Number(year), courses }));

/** A programme plan with empty choices, requirements, master's programmes, and prerequisites unless given. */
export const planOf = (code: string, years: PlanYears, overrides: Partial<ProgrammePlan> = {}): ProgrammePlan => ({
  code,
  name: code,
  choices: [],
  requirements: [],
  masters: [],
  prerequisites: [],
  years: toYears(years),
  ...overrides,
});

/** A dated programme plan for `academicYear`. */
export const datedPlan = (code: string, academicYear: string, years: PlanYears, overrides: Partial<DatedPlan> = {}): DatedPlan => ({
  ...planOf(code, years, overrides),
  academicYear,
});

/** A catalog course with empty grades, surveys, and placements unless overridden. */
export const catalogCourse = (code: string, overrides: Partial<CourseSummary> = {}) =>
  toCatalogCourse({
    code,
    name: `${code} name`,
    swedishName: overrides.name ?? `${code} name`,
    programme: null,
    recentGrades: emptyCounts(),
    attemptsPerYear: 0,
    lastResult: null,
    ended: false,
    trend: [],
    surveyAnswers: {},
    periods: [],
    examiners: [],
    paperCount: 0,
    ...overrides,
  });

/** A course evaluation round with empty means and answer counts unless overridden. */
export const evalRound = (overrides: Partial<EvaluationRound> = {}): EvaluationRound => ({
  academicYear: 2024,
  periods: "LP1",
  respondents: 50,
  answers: 10,
  minutes: null,
  means: {},
  answerCounts: {},
  ...overrides,
});
