import { toCatalogCourse } from "./catalog.ts";
import type { EvaluationRound } from "./evaluation.ts";
import { emptyCounts, type GradeCounts } from "./grades.ts";
import type { DatedPlan, PlanCourse, ProgrammePlan } from "./programme-plans.ts";
import type { CourseSummary } from "./snapshot.ts";

export const grades = (partial: Partial<GradeCounts>): GradeCounts => ({ ...emptyCounts(), ...partial });

/** A 7.5 credit elective in LP1, splitting credits evenly across `periods` unless `periodCredits` is set. */
export function planCourse(code: string, overrides: Partial<PlanCourse> = {}): PlanCourse {
  const base = {
    code,
    name: `${code} name`,
    credits: 7.5,
    periods: ["LP1" as const],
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
  return { periodCredits: base.periods.map(() => base.credits / base.periods.length), ...base };
}

export const planOf = (code: string, years: Record<number, PlanCourse[]>, overrides: Partial<ProgrammePlan> = {}): ProgrammePlan => ({
  code,
  name: code,
  choices: [],
  requirements: [],
  masters: [],
  prerequisites: [],
  years: Object.entries(years).map(([year, courses]) => ({ year: Number(year), courses })),
  ...overrides,
});

export const datedPlan = (
  academicYear: string,
  code: string,
  years: Record<number, PlanCourse[]>,
  overrides: Partial<DatedPlan> = {},
): DatedPlan => ({ academicYear, ...planOf(code, years, overrides) });

export const catalogCourse = (code: string, name = `${code} name`, extra: Partial<CourseSummary> = {}) =>
  toCatalogCourse({
    code,
    name,
    swedishName: name,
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
    ...extra,
  });

export const evalRound = (
  academicYear: number,
  answers: number,
  means: EvaluationRound["means"] = {},
  answerCounts: EvaluationRound["answerCounts"] = {},
): EvaluationRound => ({ academicYear, periods: "LP1", respondents: answers * 3, answers, minutes: null, means, answerCounts });
