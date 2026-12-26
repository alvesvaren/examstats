import { z } from "zod";
import { byName, inLanguage, type Language } from "./names.ts";

/** Study periods in calendar order. Summer and "outside study periods" come after the four regular ones. */
export const STUDY_PERIODS = ["LP1", "LP2", "LP3", "LP4", "Summer", "Other"] as const;
export type StudyPeriod = (typeof STUDY_PERIODS)[number];
/** The four study periods of the academic year, without summer and outside study periods. */
export const REGULAR_PERIODS = ["LP1", "LP2", "LP3", "LP4"] as const satisfies readonly StudyPeriod[];

/** Chalmers' themes that a degree asks for credits in: "Human, technology and society", and "Environment and sustainable development". */
export const THEMES = ["mts", "environment"] as const;
export type Theme = (typeof THEMES)[number];

/** Credits come in tenths, and summing them in floating point drifts. */
export const tenths = (credits: number) => Math.round(credits * 10) / 10;

export const planCourseSchema = z.object({
  code: z.string(),
  name: z.string(),
  /** Credits of the course's modules in this plan. */
  credits: z.number().nonnegative(),
  /** Study periods with credits, in calendar order. */
  periods: z.array(z.enum(STUDY_PERIODS)),
  /** Credits in each of `periods`, in the same order. They add up to `credits`. */
  periodCredits: z.array(z.number().nonnegative()),
  /** Chalmers' rule code, such as "O" for compulsory. `ruleNames` in the file names each code. */
  rule: z.string(),
  /** Master's track or specialisation the plan lists the course under, or null for the whole year. */
  track: z.string().nullable(),
  /** Chalmers' timetable block, such as "C+", or null when the course has none. */
  block: z.string().nullable(),
  /** Ids of the programme's choices the course is part of. */
  choices: z.array(z.int()),
  /** Credits the course gives in each theme it is part of. Often fewer than the course's credits. */
  themes: z.array(z.object({ theme: z.enum(THEMES), credits: z.number().positive() })),
  /** Examiners of the course round, by name. Empty when the round is unknown. */
  examiners: z.array(z.string()),
  /** Credits of each module of the course round, by the module code that results also use. Empty when the round is unknown. */
  modules: z.array(z.object({ code: z.string(), credits: z.number().nonnegative() })),
  /** Places on the course round when it limits them. Null when it takes everyone who qualifies, or the round is unknown. */
  seats: z.int().positive().nullable(),
  /**
   * On an upcoming master's programme's course list, but no current plan gives a course of that name. Only its name is
   * known, so it has a made-up code and no study periods or credits.
   */
  pending: z.literal(true).optional(),
  /** The upcoming master's programme's course list marks the course as preliminary. */
  preliminary: z.literal(true).optional(),
});

/**
 * A note on a set of courses in a programme. "pick" asks for at least some of them, which makes them compulsory
 * electives. "exclusive" lets only one of them count towards the degree. "recommended" suggests them, often for a track.
 */
export const planChoiceSchema = z.object({
  id: z.int(),
  kind: z.enum(["pick", "exclusive", "recommended", "other"]),
  /** Chalmers' description, such as "Among these courses you have to choose at least 2 courses", if it has one. */
  text: z.string().nullable(),
  minCourses: z.int().positive().nullable(),
  minCredits: z.number().positive().nullable(),
});

/**
 * What the programme syllabus asks of the whole degree, on top of the plan of each year: credits in a theme, or some
 * of a list of courses, which need not all be in the plan.
 */
export const planRequirementSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("theme"), theme: z.enum(THEMES), minCredits: z.number().positive() }),
  z.object({ kind: z.literal("courses"), courses: z.array(z.string()).min(1), minCourses: z.int().positive() }),
]);

export const programmePlanSchema = z.object({
  code: z.string(),
  name: z.string(),
  choices: z.array(planChoiceSchema),
  requirements: z.array(planRequirementSchema),
  /** Codes of the master's programmes that the programme's students can finish their degree with. */
  masters: z.array(z.string()),
  /** What a master's programme asks its students to have studied before it, in Chalmers' words, one paragraph each. Empty when it asks nothing. */
  prerequisites: z.array(z.string()),
  /** Years of study, from 1, with the courses planned in each. */
  years: z.array(z.object({ year: z.int().positive(), courses: z.array(planCourseSchema) })),
});

export const planInfoSchema = z.object({
  /** Academic year of the current plans, such as "2026/2027". */
  academicYear: z.string(),
  /** Chalmers' name of each rule code, such as "Compulsory courses". */
  ruleNames: z.record(z.string(), z.string()),
});

const swedishName = z.string();

/** A programme plan as the app loads it, with the Swedish name of the programme and of each course. */
export const publishedPlanSchema = programmePlanSchema.extend({
  swedishName,
  years: z.array(programmePlanSchema.shape.years.element.extend({ courses: z.array(planCourseSchema.extend({ swedishName })) })),
});
export type PublishedPlan = z.infer<typeof publishedPlanSchema>;

/** A plan with the programme and each course named in `language`. */
export const planInLanguage = (plan: PublishedPlan, language: Language) => ({
  ...inLanguage(plan, language),
  years: plan.years.map((year) => ({ ...year, courses: year.courses.map((course) => inLanguage(course, language)) })),
});

/** A programme plan of one academic year, with the programme syllabus of that year. */
export const datedPlanSchema = programmePlanSchema.extend({ academicYear: z.string() });
export type DatedPlan = z.infer<typeof datedPlanSchema>;

/** The committed file that `pnpm programme-plans` writes and `pnpm snapshot` reads: the plans of every academic year, oldest first. */
export const programmePlansFileSchema = planInfoSchema.extend({ programmes: z.array(datedPlanSchema) });

/**
 * The master's programmes of an academic year that Chalmers has announced but not yet published plans for, from its
 * accreditation matrix and each programme's course list. `pnpm snapshot` writes their plans as that year's.
 */
export const upcomingMastersSchema = z.object({
  /** Academic year the master's programmes start in, such as "2027/2028". */
  academicYear: z.string(),
  /** Chalmers' matrix of which programmes lead on to which master's programmes that year. */
  matrix: z.url(),
  /** The master's programmes each programme's students can finish their degree with, by programme code. */
  accreditations: z.record(
    z.string(),
    z.array(
      z.object({
        code: z.string(),
        /** Specialisations of the master's programme that the degree needs one of. Empty when any will do. */
        specialisations: z.array(z.string()),
      }),
    ),
  ),
  /** Each master's programme's course list on chalmers.se. */
  masters: z.record(z.string(), z.object({ courseList: z.url().nullable() })),
});
export type UpcomingMasters = z.infer<typeof upcomingMastersSchema>;

/** What the app knows of the plans before it loads one start year's. */
export const publishedPlanInfoSchema = planInfoSchema.extend({
  /** The years each programme admitted students in, oldest first, by programme code. */
  starts: z.record(z.string(), z.array(z.int())),
  /** Null once Chalmers publishes the plans of their year. */
  upcomingMasters: upcomingMastersSchema.nullable(),
});
export type PublishedPlanInfo = z.infer<typeof publishedPlanInfoSchema>;

export type PlanCourse = z.infer<typeof planCourseSchema>;
export type PlanChoice = z.infer<typeof planChoiceSchema>;
export type PlanRequirement = z.infer<typeof planRequirementSchema>;
export type ProgrammePlan = z.infer<typeof programmePlanSchema>;
export type PlanInfo = z.infer<typeof planInfoSchema>;
export type ProgrammePlansFile = z.infer<typeof programmePlansFileSchema>;

/** Where a course sits in one programme's plan, with the programme's choices it is part of. */
export const coursePlacementSchema = planCourseSchema.omit({ code: true, name: true, choices: true }).extend({
  programme: z.string(),
  programmeName: z.string(),
  year: z.int().positive(),
  choices: z.array(planChoiceSchema),
});
export type CoursePlacement = z.infer<typeof coursePlacementSchema>;

/** A course round as the course syllabus describes it. */
export interface CourseRound {
  periods: readonly StudyPeriod[];
  block: string | null;
  examiners: readonly string[];
}

const samePeriods = (a: readonly StudyPeriod[], b: readonly StudyPeriod[]) => a.join() === b.join();

/**
 * The round of a course that a plan entry refers to. Plans and syllabi share no round id, so a round matches on its
 * study periods, then on its block. Null when no round, or more than one, matches.
 */
export function roundOf<R extends CourseRound>(entry: Pick<PlanCourse, "periods" | "block">, rounds: readonly R[]): R | null {
  const inPeriods = rounds.filter((r) => samePeriods(r.periods, entry.periods));
  const candidates = inPeriods.length > 1 ? inPeriods.filter((r) => r.block === entry.block) : inPeriods;
  return candidates.length === 1 ? candidates[0]! : null;
}

export const COMPULSORY = "O";
export const ELECTIVE = "V";
/** Chalmers' rule code of a thesis. */
export const THESIS_RULE = "X";

/** Every course entry across every year of a plan. */
export const allCourses = (plan: ProgrammePlan) => plan.years.flatMap((y) => y.courses);

/** Every course entry of one year of a plan. */
export const yearCourses = (plan: ProgrammePlan, year: number) => plan.years.find((y) => y.year === year)?.courses ?? [];

/**
 * How much a plan asks of a student for a course, as a kind, a label and a rank, compulsory first. Elective courses in
 * a choice that asks for some of them are compulsory electives. Other rules, such as a thesis, take Chalmers' name.
 */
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

/** Whether a plan lists a course as one to choose, as opposed to a compulsory course or a thesis. */
export const isElective = ({ rule }: Pick<PlanCourse, "rule">) => rule === ELECTIVE;
export const isThesis = ({ rule }: Pick<PlanCourse, "rule">) => rule === THESIS_RULE;

const periodRank = (periods: readonly StudyPeriod[]) => STUDY_PERIODS.indexOf(periods[0] ?? "Other");

/** Earlier study periods first, and a course that ends in its first period before one that runs on. */
export const comparePeriods = (a: readonly StudyPeriod[], b: readonly StudyPeriod[]) =>
  periodRank(a) - periodRank(b) || a.length - b.length;

/** Every placement of every course by course code, the most required first, then by programme and year. */
export function placementsByCourse(
  programmes: readonly ProgrammePlan[],
  ruleNames: Readonly<Record<string, string>>,
): Map<string, CoursePlacement[]> {
  const placements = programmes.flatMap((programme) => {
    const choices = new Map(programme.choices.map((c) => [c.id, c]));
    return programme.years.flatMap(({ year, courses }) =>
      courses.map(({ code, name: _, choices: ids, ...course }) => ({
        code,
        placement: {
          ...course,
          programme: programme.code,
          programmeName: programme.name,
          year,
          choices: ids.flatMap((id) => choices.get(id) ?? []),
        },
      })),
    );
  });
  const rank = (p: CoursePlacement) => requirementOf(p.rule, p.choices, ruleNames).rank;
  return new Map(
    [...Map.groupBy(placements, (p) => p.code)].map(([code, group]) => [
      code,
      group
        .map((p) => p.placement)
        .toSorted(
          (a, b) => rank(a) - rank(b) || a.programme.localeCompare(b.programme) || a.year - b.year || comparePeriods(a.periods, b.periods),
        ),
    ]),
  );
}

export type TrackKind = "specialisation" | "concentration";
/** What Chalmers calls the tracks of a plan: specialisations in a master's programme, and concentrations in a programme before it. */
export const trackKind = (planCode: string): TrackKind => (planCode.startsWith("MP") ? "specialisation" : "concentration");

/** Tracks that list courses in a year of a programme, by name. */
export const tracksOf = (courses: readonly PlanCourse[]) =>
  [...new Set(courses.flatMap((c) => c.track ?? []))].toSorted((a, b) => a.localeCompare(b));

/** A round's id within a year of a plan: the course and the study periods it runs in. Safe in a URL. */
export const roundKey = (code: string, periods: readonly StudyPeriod[]) => `${code}.${periods.join("-")}`;

/**
 * The course rounds of a year of a programme plan, the earliest first. A track keeps its own rounds and the whole
 * year's. Without one, every round. A course takes the strongest of the rules the plan lists it under, and every
 * choice it is part of, in all its rounds.
 */
export function planYear(
  programme: ProgrammePlan,
  year: number,
  { track, ruleNames }: { track?: string; ruleNames: Readonly<Record<string, string>> },
) {
  const choices = new Map(programme.choices.map((c) => [c.id, c]));
  const entries = yearCourses(programme, year).filter((c) => !track || c.track === null || c.track === track);
  const courses = new Map(
    [...Map.groupBy(entries, (c) => c.code)].map(([code, group]) => {
      const ids = [...new Set(group.flatMap((c) => c.choices))].toSorted((a, b) => a - b);
      const requirement = group
        .map((c) =>
          requirementOf(
            c.rule,
            c.choices.flatMap((id) => choices.get(id) ?? []),
            ruleNames,
          ),
        )
        .toSorted((a, b) => a.rank - b.rank)[0]!;
      return [code, { requirement, choices: ids.flatMap((id) => choices.get(id) ?? []) }];
    }),
  );
  const rounds = [...Map.groupBy(entries, (c) => roundKey(c.code, c.periods))]
    .map(([key, group]) => {
      const { code, name, credits, periods, periodCredits, block, seats, themes, pending = false } = group[0]!;
      const preliminary = group.some((c) => c.preliminary);
      /** `codes` holds one course. The planner joins thesis courses that fill the year alike into one round. */
      return {
        key,
        codes: [code],
        name,
        credits,
        periods,
        periodCredits,
        block,
        seats,
        themes,
        pending,
        preliminary,
        ...courses.get(code)!,
      };
    })
    .toSorted((a, b) => comparePeriods(a.periods, b.periods) || byName(a, b));
  return {
    rounds,
    /** Choices that ask for some of this year's courses, in Chalmers' order. */
    picks: programme.choices.filter((c) => c.kind === "pick" && entries.some((e) => e.choices.includes(c.id))),
  };
}
export type PlanRound = ReturnType<typeof planYear>["rounds"][number];

/** A civil engineering programme leads on to a master's programme, which is the fourth and fifth year of the degree. */
export const MASTER_START_YEAR = 4;

/** A year of study of a degree: a year of the programme's plan or of the master's, numbered from the start of the programme. */
export interface StudyYear {
  number: number;
  plan: ProgrammePlan;
  year: number;
}

/** The years of study of a programme, and of the master's programme after it. */
export function studyYears(programme: ProgrammePlan, master?: ProgrammePlan): StudyYear[] {
  const yearsOf = (plan: ProgrammePlan, first: number) => plan.years.map(({ year }) => ({ number: first + year - 1, plan, year }));
  return [...yearsOf(programme, 1), ...(master ? yearsOf(master, MASTER_START_YEAR) : [])];
}

/** A round picked in a year of a programme's plan. */
export interface PlanPick {
  programme: string;
  year: number;
  key: string;
}

/** A round picked in a year of study, with the year's number in the degree. */
export interface StudyPick extends PlanPick {
  number: number;
}

/** Whether a student takes a course of a year of a plan: a compulsory one of the whole year or of `track`, or a round picked. */
export const takes = (course: PlanCourse, { plan, year }: { plan: string; year: number }, picks: readonly PlanPick[], track?: string) =>
  (course.rule === COMPULSORY && (course.track === null || course.track === track)) ||
  picks.some((p) => p.programme === plan && p.year === year && p.key === roundKey(course.code, course.periods));

/**
 * The courses a student's whole plan holds, each once: the compulsory ones of every year of `plans`, with those of
 * `track`, and the rounds picked in each year.
 */
export function plannedCourses(plans: readonly ProgrammePlan[], picks: readonly PlanPick[], track?: string): PlanCourse[] {
  const held = plans.flatMap((plan) =>
    plan.years.flatMap(({ year, courses }) => courses.filter((c) => takes(c, { plan: plan.code, year }, picks, track))),
  );
  return [...new Map(held.map((c) => [c.code, c])).values()];
}

/** A course's rounds this academic year, the earliest first, with their examiners and seats. */
export const roundsThisYear = (placements: readonly CoursePlacement[]) =>
  [...Map.groupBy(placements, (p) => p.periods.join("-")).values()]
    .map((group) => ({
      periods: group[0]!.periods,
      examiners: [...new Set(group.flatMap((p) => p.examiners))],
      seats: group[0]!.seats,
    }))
    .toSorted((a, b) => comparePeriods(a.periods, b.periods));

/**
 * A course's academic year in short: its rounds, and the programmes that plan it, grouped by how much they require
 * it, the most first. A programme lists each year of study it plans the course in once.
 */
export function courseYearSummary(placements: readonly CoursePlacement[], ruleNames: Readonly<Record<string, string>>) {
  const rounds = roundsThisYear(placements);
  const withRequirement = placements.map((p) => ({ ...p, requirement: requirementOf(p.rule, p.choices, ruleNames) }));
  const requirements = [...Map.groupBy(withRequirement, (p) => p.requirement.label).values()]
    .map((group) => ({
      requirement: group[0]!.requirement,
      programmes: [...Map.groupBy(group, (p) => p.programme)].map(([code, entries]) => ({
        code,
        name: entries[0]!.programmeName,
        years: [...new Set(entries.map((e) => e.year))].toSorted((a, b) => a - b),
      })),
    }))
    .toSorted((a, b) => a.requirement.rank - b.requirement.rank);
  return { rounds, requirements };
}

/** The study periods a course runs in this academic year, in calendar order, and the examiners of its rounds. */
export function courseThisYear(placements: readonly CoursePlacement[]) {
  return {
    periods: STUDY_PERIODS.filter((period) => placements.some((p) => p.periods.includes(period))),
    examiners: [...new Set(placements.flatMap((p) => p.examiners))],
  };
}

/** An academic year by its first calendar year, such as 2026 for "2026/2027". */
export const startYearOf = (academicYear: string) => Number(academicYear.slice(0, 4));
export const academicYearOf = (start: number) => `${start}/${start + 1}`;

const byAcademicYear = (a: DatedPlan, b: DatedPlan) => a.academicYear.localeCompare(b.academicYear);

/**
 * Every programme as the students who started it in `start` study it. The syllabus is the one of their first year, and
 * each year of study follows the plan of the academic year they take it in, or the newest plan before it that has
 * the year. Years that are not planned yet follow the newest plan. A programme without a plan in `start` is left out.
 */
export function cohortPlans(plans: readonly DatedPlan[], start: number): ProgrammePlan[] {
  return [...Map.groupBy(plans, (p) => p.code).values()].flatMap((group) => {
    const dated = group.toSorted(byAcademicYear);
    const first = dated.find((p) => p.academicYear === academicYearOf(start));
    if (!first) return [];
    const numbers = [...new Set(dated.flatMap((p) => p.years.map((y) => y.year)))].toSorted((a, b) => a - b);
    const years = numbers.flatMap((number) => {
      const taken = academicYearOf(start + number - 1);
      return dated.flatMap((p) => (p.academicYear <= taken ? p.years.filter((y) => y.year === number) : [])).at(-1) ?? [];
    });
    const ids = new Set(years.flatMap((y) => y.courses.flatMap((c) => c.choices)));
    const choices = new Map(dated.flatMap((p) => p.choices.filter((c) => ids.has(c.id)).map((c) => [c.id, c])));
    const { academicYear: _, ...syllabus } = first;
    return [{ ...syllabus, choices: [...choices.values()].toSorted((a, b) => a.id - b.id), years }];
  });
}

/**
 * The start year the planner shows a programme for: `requested` when the programme admitted students then, else the
 * newest it did, or the current year without a programme. The master's programme after it starts
 * `MASTER_START_YEAR - 1` years later. Until Chalmers publishes the plans of that year, `mastersPublished` is false,
 * and it follows the upcoming master's programmes when Chalmers has announced them, else the current plans.
 */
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
