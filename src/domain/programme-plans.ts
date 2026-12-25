import { z } from "zod";
import { inLanguage, namedSchema, type Language } from "./names.ts";

/** Study periods in calendar order. Summer and "outside study periods" come after the four regular ones. */
export const STUDY_PERIODS = ["LP1", "LP2", "LP3", "LP4", "Summer", "Other"] as const;
export type StudyPeriod = (typeof STUDY_PERIODS)[number];
export const REGULAR_PERIODS = ["LP1", "LP2", "LP3", "LP4"] as const satisfies readonly StudyPeriod[];

const THEMES = ["mts", "environment"] as const;
export type Theme = (typeof THEMES)[number];

/** Credits come in tenths, and summing them in floating point drifts. */
export const tenths = (credits: number) => Math.round(credits * 10) / 10;

export const COMPULSORY = "O";
export const ELECTIVE = "V";
export const THESIS_RULE = "X";

const posInt = z.int().positive();
const nonNeg = z.number().nonnegative();
const planCourseSchema = z.object({
  code: z.string(),
  name: z.string(),
  credits: nonNeg,
  periods: z.array(z.enum(STUDY_PERIODS)),
  periodCredits: z.array(nonNeg),
  rule: z.string(),
  track: z.string().nullable(),
  block: z.string().nullable(),
  choices: z.array(z.int()),
  themes: z.array(z.object({ theme: z.enum(THEMES), credits: z.number().positive() })),
  examiners: z.array(z.string()),
  modules: z.array(z.object({ code: z.string(), credits: nonNeg })),
  seats: posInt.nullable(),
  /** On an upcoming master's course list, but no current plan gives a course of that name. */
  pending: z.literal(true).optional(),
  preliminary: z.literal(true).optional(),
});

const planChoiceSchema = z.object({
  id: z.int(),
  kind: z.enum(["pick", "exclusive", "recommended", "other"]),
  text: z.string().nullable(),
  minCourses: posInt.nullable(),
  minCredits: z.number().positive().nullable(),
});

const planRequirementSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("theme"), theme: z.enum(THEMES), minCredits: z.number().positive() }),
  z.object({ kind: z.literal("courses"), courses: z.array(z.string()).min(1), minCourses: posInt }),
]);

const programmePlanSchema = z.object({
  code: z.string(),
  name: z.string(),
  choices: z.array(planChoiceSchema),
  requirements: z.array(planRequirementSchema),
  masters: z.array(z.string()),
  prerequisites: z.array(z.string()),
  years: z.array(z.object({ year: posInt, courses: z.array(planCourseSchema) })),
});

const planInfoSchema = z.object({ academicYear: z.string(), ruleNames: z.record(z.string(), z.string()) });

export const publishedPlanSchema = programmePlanSchema.extend({
  swedishName: namedSchema.shape.swedishName,
  years: z.array(z.object({ year: posInt, courses: z.array(planCourseSchema.extend({ swedishName: namedSchema.shape.swedishName })) })),
});
export type PublishedPlan = z.infer<typeof publishedPlanSchema>;

export const planInLanguage = (plan: PublishedPlan, language: Language) => ({
  ...inLanguage(plan, language),
  years: plan.years.map((year) => ({ ...year, courses: year.courses.map((course) => inLanguage(course, language)) })),
});

const datedPlanSchema = programmePlanSchema.extend({ academicYear: z.string() });
export type DatedPlan = z.infer<typeof datedPlanSchema>;
export const programmePlansFileSchema = planInfoSchema.extend({ programmes: z.array(datedPlanSchema) });

const upcomingMastersSchema = z.object({
  academicYear: z.string(),
  matrix: z.url(),
  accreditations: z.record(z.string(), z.array(z.object({ code: z.string(), specialisations: z.array(z.string()) }))),
  masters: z.record(z.string(), z.object({ courseList: z.url().nullable() })),
});
export type UpcomingMasters = z.infer<typeof upcomingMastersSchema>;

export const publishedPlanInfoSchema = planInfoSchema.extend({
  starts: z.record(z.string(), z.array(z.int())),
  upcomingMasters: upcomingMastersSchema.nullable(),
});
export type PublishedPlanInfo = z.infer<typeof publishedPlanInfoSchema>;

export type PlanCourse = z.infer<typeof planCourseSchema>;
export type PlanChoice = z.infer<typeof planChoiceSchema>;
export type PlanRequirement = z.infer<typeof planRequirementSchema>;
export type ProgrammePlan = z.infer<typeof programmePlanSchema>;
export type PlanInfo = z.infer<typeof planInfoSchema>;
export type ProgrammePlansFile = z.infer<typeof programmePlansFileSchema>;

export const coursePlacementSchema = planCourseSchema.omit({ code: true, name: true, choices: true }).extend({
  programme: z.string(),
  programmeName: z.string(),
  year: posInt,
  choices: z.array(planChoiceSchema),
});
export type CoursePlacement = z.infer<typeof coursePlacementSchema>;

export interface CourseRound {
  periods: readonly StudyPeriod[];
  block: string | null;
  examiners: readonly string[];
}

/** Matches a plan entry to its syllabus round by study periods, then block. Null when ambiguous or missing. */
export function roundOf<R extends CourseRound>(entry: Pick<PlanCourse, "periods" | "block">, rounds: readonly R[]): R | null {
  const inPeriods = rounds.filter((r) => r.periods.join() === entry.periods.join());
  const candidates = inPeriods.length > 1 ? inPeriods.filter((r) => r.block === entry.block) : inPeriods;
  return candidates.length === 1 ? candidates[0]! : null;
}

/** Requirement kind, label and rank (compulsory first). Electives in a "pick" choice are compulsory electives. */
export function requirementOf(rule: string, choices: readonly Pick<PlanChoice, "kind">[], ruleNames: Readonly<Record<string, string>>) {
  if (rule === COMPULSORY) return { kind: "compulsory", rank: 0, label: "Compulsory" } as const;
  if (rule === ELECTIVE && choices.some((c) => c.kind === "pick")) {
    return { kind: "compulsoryElective", rank: 1, label: "Compulsory elective" } as const;
  }
  if (rule === ELECTIVE) return { kind: "elective", rank: 2, label: "Elective" } as const;
  const label = (ruleNames[rule] ?? rule).replace(/ courses$/i, "");
  return { kind: rule === THESIS_RULE ? "thesis" : "other", rank: 3, label } as const;
}
export type Requirement = ReturnType<typeof requirementOf>;

export const isElective = ({ rule }: Pick<PlanCourse, "rule">) => rule === ELECTIVE;
export const isThesis = ({ rule }: Pick<PlanCourse, "rule">) => rule === THESIS_RULE;
export const allCourses = (plan: ProgrammePlan) => plan.years.flatMap((y) => y.courses);
export const yearCourses = (plan: ProgrammePlan, year: number) => plan.years.find((y) => y.year === year)?.courses ?? [];

const periodRank = (periods: readonly StudyPeriod[]) => STUDY_PERIODS.indexOf(periods[0] ?? "Other");
export const comparePeriods = (a: readonly StudyPeriod[], b: readonly StudyPeriod[]) =>
  periodRank(a) - periodRank(b) || a.length - b.length;

/** Every placement of every course by code, most required first, then programme, year and period. */
export function placementsByCourse(
  programmes: readonly ProgrammePlan[],
  ruleNames: Readonly<Record<string, string>>,
): Map<string, CoursePlacement[]> {
  const rank = (p: CoursePlacement) => requirementOf(p.rule, p.choices, ruleNames).rank;
  const entries = programmes.flatMap((programme) => {
    const choices = new Map(programme.choices.map((c) => [c.id, c]));
    return programme.years.flatMap(({ year, courses }) =>
      courses.map(
        ({ code, name: _, choices: ids, ...course }) =>
          [
            code,
            {
              ...course,
              programme: programme.code,
              programmeName: programme.name,
              year,
              choices: ids.flatMap((id) => choices.get(id) ?? []),
            },
          ] as const,
      ),
    );
  });
  return new Map(
    [...Map.groupBy(entries, ([code]) => code)].map(([code, group]) => [
      code,
      group
        .map(([, placement]) => placement)
        .toSorted(
          (a, b) => rank(a) - rank(b) || a.programme.localeCompare(b.programme) || a.year - b.year || comparePeriods(a.periods, b.periods),
        ),
    ]),
  );
}

export type TrackKind = "specialisation" | "concentration";
export const trackKind = (planCode: string): TrackKind => (planCode.startsWith("MP") ? "specialisation" : "concentration");
export const tracksOf = (courses: readonly PlanCourse[]) =>
  [...new Set(courses.flatMap((c) => c.track ?? []))].toSorted((a, b) => a.localeCompare(b));

/** A round's URL-safe id within a year of a plan. */
export const roundKey = (code: string, periods: readonly StudyPeriod[]) => `${code}.${periods.join("-")}`;

export const MASTER_START_YEAR = 4;
export interface StudyYear {
  number: number;
  plan: ProgrammePlan;
  year: number;
}
export interface StudyPick {
  number: number;
  programme: string;
  year: number;
  key: string;
}

export function studyYears(programme: ProgrammePlan, master?: ProgrammePlan): StudyYear[] {
  const yearsOf = (plan: ProgrammePlan, first: number) => plan.years.map(({ year }) => ({ number: first + year - 1, plan, year }));
  return [...yearsOf(programme, 1), ...(master ? yearsOf(master, MASTER_START_YEAR) : [])];
}

export const takes = (
  course: PlanCourse,
  { plan, year }: { plan: string; year: number },
  picks: readonly Pick<StudyPick, "programme" | "year" | "key">[],
  track?: string,
) =>
  (course.rule === COMPULSORY && (course.track === null || course.track === track)) ||
  picks.some((p) => p.programme === plan && p.year === year && p.key === roundKey(course.code, course.periods));

/** Courses held across `plans` (compulsory of whole year or `track`, plus picks), each once. */
export function plannedCourses(
  plans: readonly ProgrammePlan[],
  picks: readonly Pick<StudyPick, "programme" | "year" | "key">[],
  track?: string,
): PlanCourse[] {
  const held = plans.flatMap((plan) =>
    plan.years.flatMap(({ year, courses }) => courses.filter((c) => takes(c, { plan: plan.code, year }, picks, track))),
  );
  return [...new Map(held.map((c) => [c.code, c])).values()];
}

export const roundsThisYear = (placements: readonly CoursePlacement[]) =>
  [...Map.groupBy(placements, (p) => p.periods.join("-")).values()]
    .map((group) => ({
      periods: group[0]!.periods,
      examiners: [...new Set(group.flatMap((p) => p.examiners))],
      seats: group[0]!.seats,
    }))
    .toSorted((a, b) => comparePeriods(a.periods, b.periods));

/** Course's rounds and planning programmes grouped by requirement, most required first. */
export function courseYearSummary(placements: readonly CoursePlacement[], ruleNames: Readonly<Record<string, string>>) {
  const withReq = placements.map((p) => ({ ...p, requirement: requirementOf(p.rule, p.choices, ruleNames) }));
  const requirements = [...Map.groupBy(withReq, (p) => p.requirement.label).values()]
    .map((group) => ({
      requirement: group[0]!.requirement,
      programmes: [...Map.groupBy(group, (p) => p.programme)].map(([code, entries]) => ({
        code,
        name: entries[0]!.programmeName,
        years: [...new Set(entries.map((e) => e.year))].toSorted((a, b) => a - b),
      })),
    }))
    .toSorted((a, b) => a.requirement.rank - b.requirement.rank);
  return { rounds: roundsThisYear(placements), requirements };
}

export const courseThisYear = (placements: readonly CoursePlacement[]) => ({
  periods: STUDY_PERIODS.filter((period) => placements.some((p) => p.periods.includes(period))),
  examiners: [...new Set(placements.flatMap((p) => p.examiners))],
});

export const startYearOf = (academicYear: string) => Number(academicYear.slice(0, 4));
export const academicYearOf = (start: number) => `${start}/${start + 1}`;

/**
 * Programmes for students starting in `start`: syllabus from `start`, each year from the plan of the academic year
 * taken (or the newest earlier plan with that year). Programmes without a plan in `start` are left out.
 */
export function cohortPlans(plans: readonly DatedPlan[], start: number): ProgrammePlan[] {
  return [...Map.groupBy(plans, (p) => p.code).values()].flatMap((group) => {
    const dated = group.toSorted((a, b) => a.academicYear.localeCompare(b.academicYear));
    const first = dated.find((p) => p.academicYear === academicYearOf(start));
    if (!first) return [];
    const numbers = [...new Set(dated.flatMap((p) => p.years.map((y) => y.year)))].toSorted((a, b) => a - b);
    const years = numbers.flatMap((number) => {
      const taken = academicYearOf(start + number - 1);
      for (const plan of dated.toReversed()) {
        if (plan.academicYear > taken) continue;
        const found = plan.years.find((y) => y.year === number);
        if (found) return [found];
      }
      return [];
    });
    const ids = new Set(years.flatMap((y) => y.courses.flatMap((c) => c.choices)));
    const choices = new Map(dated.flatMap((p) => p.choices.filter((c) => ids.has(c.id)).map((c) => [c.id, c])));
    const { academicYear: _, ...syllabus } = first;
    return [{ ...syllabus, choices: [...choices.values()].toSorted((a, b) => a.id - b.id), years }];
  });
}

/** Resolves start year and master's plan year; uses upcoming or current plans until the master's year is published. */
export function cohortOf({ academicYear, starts, upcomingMasters }: PublishedPlanInfo, programme: string | undefined, requested?: number) {
  const current = startYearOf(academicYear);
  const admitted = starts[programme ?? ""] ?? [];
  const start = requested !== undefined && admitted.includes(requested) ? requested : (admitted.at(-1) ?? current);
  const masterStart = start + MASTER_START_YEAR - 1;
  const mastersPublished = masterStart <= current;
  const upcoming = mastersPublished ? null : upcomingMasters;
  const masterPlans = mastersPublished ? masterStart : upcoming ? startYearOf(upcoming.academicYear) : current;
  return { start, admitted, masterStart, masterPlans, mastersPublished, upcomingMasters: upcoming };
}
