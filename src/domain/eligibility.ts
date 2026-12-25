import { z } from "zod";
import { namedSchema, normalize } from "./names.ts";
import { REGULAR_PERIODS, startYearOf, takes, yearCourses, type StudyPeriod, type StudyPick, type StudyYear } from "./programme-plans.ts";

const guideCourseSchema = z.object({
  codes: z.array(z.string()).min(1),
  name: z.string(),
  /** Registration by the April deadline suffices (marked with `*` in the guide). */
  registration: z.boolean(),
});
export type GuideCourse = z.infer<typeof guideCourseSchema>;

export type CourseRule =
  | ({ kind: "course" } & GuideCourse)
  | { kind: "all"; of: CourseRule[] }
  | { kind: "any"; of: CourseRule[] }
  | { kind: "atLeast"; count: number; of: CourseRule[] };

const courseRuleSchema: z.ZodType<CourseRule> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    guideCourseSchema.extend({ kind: z.literal("course") }),
    z.object({ kind: z.literal("all"), of: z.array(courseRuleSchema).min(2) }),
    z.object({ kind: z.literal("any"), of: z.array(courseRuleSchema).min(2) }),
    z.object({ kind: z.literal("atLeast"), count: z.int().positive(), of: z.array(courseRuleSchema).min(2) }),
  ]),
);

const admissionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("compulsory") }),
  z.object({ kind: z.literal("courses"), rule: courseRuleSchema }),
  z.object({ kind: z.literal("regulations") }),
  z.object({ kind: z.literal("words"), text: z.string() }),
]);
export type Admission = z.infer<typeof admissionSchema>;

const lineCorrectionSchema = z.object({ guide: z.string(), corrected: z.string() });

export const guideCorrectionsFileSchema = z.array(
  lineCorrectionSchema.extend({ master: z.string(), specialisation: z.string().nullable(), programme: z.string(), reason: z.string() }),
);
export type GuideCorrection = z.infer<typeof guideCorrectionsFileSchema>[number];

const guideEntrySchema = z.object({
  programme: z.string(),
  path: z.enum(["fiveYear", "threeYear"]).nullable(),
  admission: admissionSchema,
  recommended: z.array(guideCourseSchema),
  corrections: z.array(lineCorrectionSchema).default([]),
});
export type GuideEntry = z.infer<typeof guideEntrySchema>;

const guideMasterSchema = z.object({
  code: z.string(),
  specialisation: z.string().nullable(),
  entries: z.array(guideEntrySchema),
  recommended: z.array(guideCourseSchema),
});
export type GuideMaster = z.infer<typeof guideMasterSchema>;

export const eligibilityFileSchema = z.object({
  academicYear: z.string(),
  source: z.url(),
  masters: z.array(guideMasterSchema),
});
export type EligibilityFile = z.infer<typeof eligibilityFileSchema>;

export const publishedEligibilitySchema = eligibilityFileSchema.extend({ names: z.record(z.string(), namedSchema) });
export type PublishedEligibility = z.infer<typeof publishedEligibilitySchema>;

export const coursesOf = (rule: CourseRule): GuideCourse[] => (rule.kind === "course" ? [rule] : rule.of.flatMap(coursesOf));

export const guideCourses = (masters: readonly GuideMaster[]) =>
  masters.flatMap((m) => [
    ...m.recommended,
    ...m.entries.flatMap((e) => [...e.recommended, ...(e.admission.kind === "courses" ? coursesOf(e.admission.rule) : [])]),
  ]);

interface HeldCourse {
  code: string;
  year: number;
  periods: readonly StudyPeriod[];
}
export interface OfferedCourse extends HeldCourse {
  name: string;
}

/** Master's application happens in April during LP4 of year 3; completed courses must finish by LP3. */
export const APPLICATION_YEAR = 3;
const COMPLETED_IN_TIME: readonly StudyPeriod[] = ["LP1", "LP2", "LP3"];

const endsWithin = (course: HeldCourse, periods: readonly StudyPeriod[]) =>
  course.year < APPLICATION_YEAR ||
  (course.year === APPLICATION_YEAR && course.periods.length > 0 && course.periods.every((p) => periods.includes(p)));

function heldByDeadline(courses: readonly HeldCourse[]) {
  const codes = (periods: readonly StudyPeriod[]) => new Set(courses.filter((c) => endsWithin(c, periods)).map((c) => c.code));
  return { completed: codes(COMPLETED_IN_TIME), registered: codes(REGULAR_PERIODS) };
}
type Held = ReturnType<typeof heldByDeadline>;

const holds = (course: GuideCourse, held: Held) =>
  course.codes.some((code) => held.completed.has(code) || (course.registration && held.registered.has(code)));

/** Narrows `rule` to the branches met by `held` in one pass, or undefined when unmet. */
function narrowTo(rule: CourseRule, held: Held): CourseRule | undefined {
  if (rule.kind === "course") return holds(rule, held) ? rule : undefined;
  const kept = rule.of.flatMap((r) => narrowTo(r, held) ?? []);
  const need = rule.kind === "all" ? rule.of.length : rule.kind === "any" ? 1 : rule.count;
  if (kept.length < need) return undefined;
  if (rule.kind === "all") return { ...rule, of: kept };
  if (kept.length === 1) return kept[0];
  return kept.length === need ? { kind: "all", of: kept } : { ...rule, of: kept };
}

/** Whether a single course satisfies one of a rule's courses in time for the deadline. */
export const countsTowards = (rule: CourseRule, course: HeldCourse) =>
  coursesOf(rule).some((c) => c.codes.includes(course.code) && endsWithin(course, c.registration ? REGULAR_PERIODS : COMPLETED_IN_TIME));

function firstYears(years: readonly StudyYear[], picks: readonly StudyPick[], track: string | undefined) {
  const courses = years
    .filter(({ number }) => number <= APPLICATION_YEAR)
    .flatMap(({ number, plan, year }) =>
      yearCourses(plan, year).map((course) => ({
        offered: { code: course.code, name: course.name, year: number, periods: course.periods },
        taken: takes(course, { plan: plan.code, year }, picks, track),
      })),
    );
  return { taken: courses.filter((c) => c.taken).map((c) => c.offered), offered: courses.map((c) => c.offered) };
}

/** Evaluates an admission requirement against the courses taken and offered in years 1–3. */
export function eligibilityOf(
  admission: Admission,
  { taken, offered }: { taken: readonly OfferedCourse[]; offered: readonly OfferedCourse[] },
) {
  if (admission.kind !== "courses") return admission;
  const inTime = heldByDeadline(taken);
  const inPlans = heldByDeadline([...taken, ...offered]);
  const everyCode = new Set([...taken, ...offered].map((c) => c.code));
  const anyTime = { completed: everyCode, registered: everyCode };
  const terms = admission.rule.kind === "all" ? admission.rule.of : [admission.rule];
  const clauses = terms.map((rule) => {
    const inTimeNarrow = narrowTo(rule, inTime);
    const met = Boolean(inTimeNarrow);
    const inPlansNarrow = inTimeNarrow ?? narrowTo(rule, inPlans);
    const anyTimeNarrow = inPlansNarrow ?? narrowTo(rule, anyTime);
    const split = (list: readonly OfferedCourse[]) => {
      const onTime: OfferedCourse[] = [];
      const late: OfferedCourse[] = [];
      for (const course of list) {
        if (countsTowards(rule, course)) onTime.push(course);
        else if (coursesOf(rule).some((c) => c.codes.includes(course.code))) late.push(course);
      }
      return [onTime, late] as const;
    };
    const [held, late] = split(taken);
    const [offeredOnTime, offeredLate] = met ? [[], []] : split(offered);
    const [have, need] = rule.kind === "atLeast" ? [rule.of.filter((r) => narrowTo(r, inTime)).length, rule.count] : [Number(met), 1];
    return {
      rule,
      met,
      have,
      need,
      held,
      late,
      offered: offeredOnTime,
      offeredLate,
      reach: inPlansNarrow ? "plans" : anyTimeNarrow ? "late" : "outside",
      withinPlans: anyTimeNarrow ?? rule,
    };
  });
  return { kind: "courses" as const, met: clauses.every((c) => c.met), clauses };
}
export type Clause = Extract<ReturnType<typeof eligibilityOf>, { kind: "courses" }>["clauses"][number];

/**
 * Checks a student's plan against the eligibility guide for `master` (and `masterTrack` when it has its own section).
 * Returns undefined if the guide is for a later year or does not list the master's programme.
 */
export function admissionTo(
  guide: Pick<EligibilityFile, "academicYear" | "masters">,
  master: string,
  masterTrack: string | undefined,
  input: {
    programme: string;
    masterStart: number;
    years: readonly StudyYear[];
    picks: readonly StudyPick[];
    track: string | undefined;
  },
) {
  const year = startYearOf(guide.academicYear);
  if (year > input.masterStart) return undefined;
  const sections = guide.masters.filter((m) => m.code === master);
  const section =
    sections.find(
      (m) => m.specialisation !== null && masterTrack !== undefined && normalize(m.specialisation) === normalize(masterTrack),
    ) ?? sections.find((m) => m.specialisation === null);
  if (!section) return undefined;
  // The planner covers the five-year degree, so three-year-only entries do not apply.
  const entries = section.entries.filter((e) => e.programme === input.programme && e.path !== "threeYear");
  const entry = entries.find((e) => e.path === "fiveYear") ?? entries[0];
  const admission = entry?.admission ?? ({ kind: "regulations" } as const);
  return {
    specialisation: section.specialisation,
    admission,
    recommended: [...section.recommended, ...(entry?.recommended ?? [])],
    corrections: entry?.corrections ?? [],
    fit: year === input.masterStart ? "own" : "earlier",
    eligibility: eligibilityOf(admission, firstYears(input.years, input.picks, input.track)),
  };
}
export type AdmissionCheck = NonNullable<ReturnType<typeof admissionTo>>;
