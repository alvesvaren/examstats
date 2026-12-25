import { z } from "zod";
import { compareSortValues, defaultSortDir, sortValueOf, surveyColumn, type CatalogCourse, type SortDir } from "./catalog.ts";
import { APPLICATION_YEAR, countsTowards, type Clause } from "./eligibility.ts";
import { OTHER_QUESTIONS, type OtherQuestion } from "./evaluation.ts";
import { byName, normalize, otherNameOf, words, type InLanguage } from "./names.ts";
import {
  allCourses,
  cohortOf,
  comparePeriods,
  isElective,
  MASTER_START_YEAR,
  plannedCourses,
  REGULAR_PERIODS,
  requirementOf,
  roundKey,
  STUDY_PERIODS,
  studyYears,
  tenths,
  trackKind,
  tracksOf,
  yearCourses,
  type PlanChoice,
  type PlanCourse,
  type PlanRequirement,
  type ProgrammePlan,
  type PublishedPlanInfo,
  type StudyPeriod,
  type StudyPick,
  type StudyYear,
  type UpcomingMasters,
} from "./programme-plans.ts";

const PLANNER_SORT_KEYS = ["rating", "passRate", ...OTHER_QUESTIONS] as const;
export type PlannerSortKey = (typeof PLANNER_SORT_KEYS)[number];
export const PERIOD_CREDITS = 15;
export const UNSCHEDULED = "Unscheduled";
const LANES = [...STUDY_PERIODS, UNSCHEDULED] as const;
export type Lane = (typeof LANES)[number];
/** Choice of no track: shows courses of every track. */
export const NO_TRACK = "";

const opt = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const posInt = z.int().positive();

export const plannerSearchSchema = z.object({
  programme: opt(z.string()),
  start: opt(z.int()),
  year: opt(posInt),
  master: opt(z.string()),
  track: opt(z.string()),
  period: opt(z.enum(LANES)),
  sort: opt(z.enum(PLANNER_SORT_KEYS)),
  dir: opt(z.enum(["asc", "desc"])),
  survey: opt(z.enum(OTHER_QUESTIONS)),
  picked: opt(z.array(z.string())),
});
export type PlannerSearch = z.infer<typeof plannerSearchSchema>;

const plannerMemorySchema = z.object({
  last: z.object({ programme: z.string(), start: z.int().optional(), year: posInt.optional(), track: z.string().optional() }).optional(),
  picks: z.record(z.string(), z.array(z.string())),
  masters: z.record(z.string(), z.string()).default({}),
  starts: z.record(z.string(), z.int()).default({}),
  tracks: z.record(z.string(), z.string()).default({}),
});
export type PlannerMemory = z.infer<typeof plannerMemorySchema>;

const planKey = (programme: string, year: number) => `${programme}.${year}`;

export function parsePlannerMemory(stored: string | null): PlannerMemory {
  try {
    return plannerMemorySchema.parse(JSON.parse(stored ?? ""));
  } catch {
    return { picks: {}, masters: {}, starts: {}, tracks: {} };
  }
}

function setEntry<V>(record: Readonly<Record<string, V>>, key: string, value: V | undefined): Record<string, V> {
  const { [key]: _, ...rest } = record;
  return value === undefined ? rest : { ...rest, [key]: value };
}

export const withLastProgramme =
  (programme: string) =>
  (memory: PlannerMemory): PlannerMemory => ({ ...memory, last: { programme } });

export const plannerCohort = (info: PublishedPlanInfo, search: Pick<PlannerSearch, "programme" | "start">, memory: PlannerMemory) =>
  cohortOf(info, search.programme, search.start ?? memory.starts[search.programme ?? ""]);

export interface Accreditation {
  specialisations: readonly string[];
  courseList: string | null;
}

function accreditedMasters(programme: ProgrammePlan, upcoming: UpcomingMasters | null): Map<string, Accreditation> {
  return new Map(
    upcoming
      ? (upcoming.accreditations[programme.code] ?? []).map(({ code, specialisations }) => [
          code,
          { specialisations, courseList: upcoming.masters[code]?.courseList ?? null },
        ])
      : programme.masters.map((code) => [code, { specialisations: [], courseList: null }]),
  );
}

/** Resolves URL search params and device memory together; URL values represent a shared plan and win over memory. */
export function resolvePlanner({
  search,
  memory,
  cohort,
  plans,
  masterPlans,
  names,
}: {
  search: PlannerSearch;
  memory: PlannerMemory;
  cohort: ReturnType<typeof plannerCohort>;
  plans: readonly ProgrammePlan[];
  masterPlans: readonly ProgrammePlan[];
  names: Readonly<Record<string, InLanguage>>;
}) {
  const programme = plans.find((p) => p.code === search.programme);
  if (!programme) return { kind: "search" as const, programmes: plans, names };

  const accredited = accreditedMasters(programme, cohort.upcomingMasters);
  const masters = masterPlans.filter((p) => accredited.has(p.code));
  const master = masters.find((p) => p.code === (search.master ?? memory.masters[programme.code]));
  const years = studyYears(programme, master);
  const choosingMaster = !master && masters.length > 0 && search.year === MASTER_START_YEAR;
  const current = years.find((y) => y.number === search.year) ?? years[0];
  const tracks = choosingMaster || !current ? [] : tracksOf(yearCourses(current.plan, current.year));
  const trackChoice =
    current && [search.track, memory.tracks[current.plan.code]].find((t) => t === NO_TRACK || (t !== undefined && tracks.includes(t)));
  const masterAccreditation = master && accredited.get(master.code);
  const degreeTracks = master && current?.plan === master ? (masterAccreditation?.specialisations ?? []) : [];
  const tracksWithoutDegree = degreeTracks.length > 0 ? tracks.filter((t) => !degreeTracks.includes(t)) : [];
  const trackOf = (plan: ProgrammePlan) => (current?.plan === plan ? trackChoice : memory.tracks[plan.code]) || undefined;
  const pickedKeys = current ? (search.picked ?? memory.picks[planKey(current.plan.code, current.year)] ?? []) : [];
  const otherPicks: StudyPick[] = current
    ? years
        .filter(({ number }) => number !== current.number)
        .flatMap(({ number, plan, year }) =>
          (memory.picks[planKey(plan.code, year)] ?? []).map((key) => ({ number, programme: plan.code, year, key })),
        )
    : [];
  return {
    kind: "plan" as const,
    search,
    memory,
    cohort,
    programme,
    otherName: otherNameOf(names, programme.code),
    accredited,
    masters,
    master,
    masterAccreditation,
    years,
    choosingMaster,
    showsMasters: Boolean(master) || choosingMaster,
    current,
    choosingStart: cohort.admitted.length > 1 && (search.start ?? memory.starts[programme.code]) === undefined,
    tracks,
    tracksWithoutDegree,
    trackKind: trackKind(current?.plan.code ?? programme.code),
    track: trackChoice || undefined,
    choosingTrack: tracks.length > 0 && trackChoice === undefined,
    pickedKeys,
    otherPicks,
    picks: current
      ? [...otherPicks, ...pickedKeys.map((key) => ({ number: current.number, programme: current.plan.code, year: current.year, key }))]
      : [],
    programmeTrack: trackOf(programme),
    masterTrack: master && trackOf(master),
    courseList: master && current?.plan === master ? (masterAccreditation?.courseList ?? null) : null,
  };
}
export type PlanState = Extract<ReturnType<typeof resolvePlanner>, { kind: "plan" }>;

export type PlannerAction =
  | { type: "showYear"; year: number }
  | { type: "showTrack"; track: string }
  | { type: "chooseMaster"; master: string | undefined }
  | { type: "showStart"; start: number }
  | { type: "setPicks"; keys: readonly string[]; period?: Lane }
  | { type: "view"; changes: Pick<PlannerSearch, "period" | "sort" | "dir" | "survey"> };

interface PlannerStep {
  search: Partial<PlannerSearch>;
  remember?: (memory: PlannerMemory) => PlannerMemory;
}

/** Computes URL search changes and memory updater for a planner action. */
export function plannerStep(state: PlanState, action: PlannerAction): PlannerStep {
  const { programme, cohort, current, track, memory, years } = state;
  const { start } = cohort;
  const shown = (view: { start?: number; year?: number; track?: string }): PlannerMemory["last"] => ({
    programme: programme.code,
    start,
    year: current?.number,
    track,
    ...view,
  });
  const goTo = (
    shownYears: readonly StudyYear[],
    year: number,
    master: string | undefined,
    patch?: (m: PlannerMemory) => PlannerMemory,
  ): PlannerStep => {
    const target = shownYears.find((y) => y.number === year);
    const nextTrack = target && memory.tracks[target.plan.code];
    return {
      search: {
        start,
        year,
        master,
        track: nextTrack,
        period: undefined,
        picked: target && memory.picks[planKey(target.plan.code, target.year)],
      },
      remember: (m) => ({ ...(patch ? patch(m) : m), last: shown({ year, track: nextTrack || undefined }) }),
    };
  };

  switch (action.type) {
    case "showYear":
      return goTo(years, action.year, state.master?.code);
    case "chooseMaster":
      return goTo(
        studyYears(
          programme,
          state.masters.find((p) => p.code === action.master),
        ),
        MASTER_START_YEAR,
        action.master,
        (m) => ({ ...m, masters: setEntry(m.masters, programme.code, action.master || undefined) }),
      );
    case "showTrack":
      return current
        ? {
            search: { track: action.track },
            remember: (m) => ({
              ...m,
              tracks: setEntry(m.tracks, current.plan.code, action.track),
              last: shown({ track: action.track || undefined }),
            }),
          }
        : { search: {} };
    case "showStart":
      return {
        search: { start: action.start, track: undefined, period: undefined },
        remember: (m) => ({
          ...m,
          starts: setEntry(m.starts, programme.code, action.start),
          last: shown({ start: action.start, track: undefined }),
        }),
      };
    case "setPicks":
      return current
        ? {
            search: { ...(action.period && { period: action.period }), picked: action.keys.length ? [...action.keys] : undefined },
            remember: (m) => ({
              ...m,
              picks: setEntry(m.picks, planKey(current.plan.code, current.year), action.keys.length ? [...action.keys] : undefined),
              last: shown({}),
            }),
          }
        : { search: {} };
    case "view":
      return { search: action.changes };
  }
}

const sameCourse = (a: { codes: readonly string[] }, b: { codes: readonly string[] }) => a.codes.some((c) => b.codes.includes(c));
const isStudyPeriod = (p: string): p is StudyPeriod => (STUDY_PERIODS as readonly string[]).includes(p);
/** "B+" is block B with extra hours, so the two meet. */
const blockLetter = (block: string | null) => block?.match(/[A-D]/)?.[0] ?? null;
const inLane = (round: { periods: readonly StudyPeriod[] }, lane: Lane) =>
  lane === UNSCHEDULED ? round.periods.length === 0 : round.periods.includes(lane);
const creditsIn = (rounds: readonly { periods: readonly StudyPeriod[]; periodCredits: readonly number[] }[], period: StudyPeriod) =>
  tenths(rounds.reduce((sum, r) => sum + (r.periodCredits[r.periods.indexOf(period)] ?? 0), 0));

const amountTowards = (requirement: PlanRequirement, { code, themes }: Pick<PlanCourse, "code" | "themes">) =>
  requirement.kind === "theme"
    ? (themes.find((t) => t.theme === requirement.theme)?.credits ?? 0)
    : Number(requirement.courses.includes(code));

function requirementProgress(requirement: PlanRequirement, courses: readonly Pick<PlanCourse, "code" | "themes">[]) {
  const have = tenths(courses.reduce((sum, c) => sum + amountTowards(requirement, c), 0));
  const [need, unit] =
    requirement.kind === "theme" ? ([requirement.minCredits, "credits"] as const) : ([requirement.minCourses, "courses"] as const);
  return { have, need, unit, done: have >= need };
}

function pickProgress(pick: PlanChoice, programme: ProgrammePlan, courses: readonly PlanCourse[]) {
  const members = new Set(
    allCourses(programme)
      .filter((c) => c.choices.includes(pick.id))
      .map((c) => c.code),
  );
  const mine = courses.filter((c) => members.has(c.code));
  const inCourses = pick.minCourses !== null;
  const have = inCourses ? mine.length : tenths(mine.reduce((sum, r) => sum + r.credits, 0));
  const need = pick.minCourses ?? pick.minCredits;
  return { have, need, unit: inCourses ? "courses" : "credits", done: need !== null && have >= need } as const;
}
export type PickProgress = ReturnType<typeof pickProgress>;

/** Builds the year's fixed rounds, selectable candidate rounds (with stats), and compulsory-elective picks. */
function buildYearRounds(
  programme: ProgrammePlan,
  year: number,
  { track, ruleNames, stats }: { track?: string; ruleNames: Readonly<Record<string, string>>; stats: ReadonlyMap<string, CatalogCourse> },
) {
  const choices = new Map(programme.choices.map((c) => [c.id, c]));
  const entries = yearCourses(programme, year).filter((c) => !track || c.track === null || c.track === track);
  const courseMeta = new Map(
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
        preliminary: group.some((c) => c.preliminary),
        ...courseMeta.get(code)!,
      };
    })
    .toSorted((a, b) => comparePeriods(a.periods, b.periods) || byName(a, b));

  // Merge thesis courses that fill the year identically; a multi-course round has no single seat count or stats page.
  const theses = [
    ...Map.groupBy(
      rounds.filter((r) => r.requirement.kind === "thesis"),
      (r) => `${r.periods.join()}:${r.periodCredits.join()}`,
    ).values(),
  ].map((group) => {
    const first = group[0]!;
    return group.length === 1 ? first : { ...first, codes: group.flatMap((r) => r.codes), name: first.requirement.label, seats: null };
  });
  const withStats = (round: (typeof rounds)[number]) => ({
    ...round,
    stats: round.codes.length === 1 ? stats.get(round.codes[0]!) : undefined,
  });
  const compulsory = rounds.filter((r) => r.requirement.kind === "compulsory");
  const countByCourse = Map.groupBy(compulsory, (r) => r.codes.join());
  const givenOnce = (r: (typeof rounds)[number]) => countByCourse.get(r.codes.join())?.length === 1;
  const fixedThesis = theses.length === 1;
  const optional = rounds.filter((r) => r.requirement.kind !== "compulsory" && r.requirement.kind !== "thesis");
  return {
    fixed: [...compulsory.filter(givenOnce), ...(fixedThesis ? theses : [])].map(withStats),
    candidates: [...compulsory.filter((r) => !givenOnce(r)), ...optional, ...(fixedThesis ? [] : theses)].map(withStats),
    picks: programme.choices.filter((c) => c.kind === "pick" && entries.some((e) => e.choices.includes(c.id))),
  };
}
export type PlannerRound = ReturnType<typeof buildYearRounds>["candidates"][number];

/** Adds or removes `round` from `picked`, moving any other round of the same course out of the year. */
export function togglePick(
  picked: readonly string[],
  round: Pick<PlannerRound, "key" | "codes">,
  candidates: readonly Pick<PlannerRound, "key" | "codes">[],
): string[] {
  if (picked.includes(round.key)) return picked.filter((key) => key !== round.key);
  const otherRounds = new Set(candidates.filter((c) => sameCourse(c, round)).map((c) => c.key));
  return [...picked.filter((key) => !otherRounds.has(key)), round.key];
}

const clashWith = (round: PlannerRound, pool: readonly PlannerRound[]) => {
  const block = blockLetter(round.block);
  return block
    ? pool.find((o) => !sameCourse(o, round) && blockLetter(o.block) === block && o.periods.some((p) => round.periods.includes(p)))
    : undefined;
};

type RoundWarning = { kind: "sameLectures"; name: string; fixed: boolean } | { kind: "exclusive"; name: string };

/** Everything a year of the planner displays: lane cards, sorted candidate list, warnings, and degree/admission progress. */
export function yearView({
  years,
  current,
  track,
  pickedKeys,
  otherPicks,
  period: shownPeriod,
  sort = "rating",
  dir = defaultSortDir(sort),
  survey,
  stats,
  ruleNames,
  admission = [],
}: {
  years: readonly StudyYear[];
  current: StudyYear;
  track: string | undefined;
  pickedKeys: readonly string[];
  otherPicks: readonly StudyPick[];
  period?: Lane;
  sort?: PlannerSortKey;
  dir?: SortDir;
  survey?: OtherQuestion;
  stats: ReadonlyMap<string, CatalogCourse>;
  ruleNames: Readonly<Record<string, string>>;
  admission?: readonly Clause[];
}) {
  const { plan: yearProgramme, year } = current;
  const { fixed, candidates, picks } = buildYearRounds(yearProgramme, year, { track, ruleNames, stats });
  const pickedSet = new Set(pickedKeys);
  const picked = candidates.filter((c) => pickedSet.has(c.key));
  const fixedSet = new Set(fixed);
  const plan = [...fixed, ...picked];
  const yearRounds = [...fixed, ...candidates];
  // Pending courses have no known periods yet, so show all four regular study periods.
  const always = yearRounds.some((r) => r.pending) ? REGULAR_PERIODS : [];
  const lanes = LANES.filter((l) => (always as readonly Lane[]).includes(l) || yearRounds.some((r) => inLane(r, l)));
  const choosable = (l: Lane) => candidates.some((r) => inLane(r, l));
  const lane =
    lanes.find((l) => l === shownPeriod) ??
    lanes.find((l) => l !== UNSCHEDULED && creditsIn(plan, l) < PERIOD_CREDITS && choosable(l)) ??
    lanes.find(choosable) ??
    lanes[0];

  const plans = [...new Set(years.map((y) => y.plan))];
  const allPicks = [...otherPicks, ...picked.map((r) => ({ programme: yearProgramme.code, year, key: r.key }))];
  const courses = plannedCourses(plans, allPicks, track);
  const pickRules = picks.map((pick, marker) => ({ pick, marker, progress: pickProgress(pick, yearProgramme, courses) }));
  // Keep requirements a plan's own compulsory courses do not satisfy; lists of courses before themes for marker numbering.
  const openReqs = plans.flatMap((p) => {
    const compulsory = plannedCourses([p], [], track);
    return p.requirements.filter((r) => !requirementProgress(r, compulsory).done);
  });
  const degreeRules = openReqs
    .map((requirement) => ({ requirement, ...requirementProgress(requirement, courses) }))
    .toSorted((a, b) => Number(a.requirement.kind === "theme") - Number(b.requirement.kind === "theme"))
    .map((rule, index) => ({ ...rule, marker: pickRules.length + index }));

  const roundCounts = (rule: Clause["rule"], round: PlannerRound) =>
    round.codes.some((code) => countsTowards(rule, { code, year: current.number, periods: round.periods }));
  const admissionRules =
    current.number <= APPLICATION_YEAR
      ? admission
          .filter(({ rule, reach }) => reach === "plans" && yearRounds.some((r) => roundCounts(rule, r)))
          .map((clause, index) => ({ ...clause, marker: pickRules.length + degreeRules.length + index }))
      : [];

  const elsewhereOf = (round: PlannerRound) => {
    const inCurrent = picked.find((r) => sameCourse(r, round));
    if (inCurrent) return inCurrent.key === round.key ? undefined : { periods: inCurrent.periods as readonly StudyPeriod[] };
    for (const pick of otherPicks) {
      const [code, periodsStr] = pick.key.split(".");
      if (code && round.codes.includes(code)) return { year: pick.number, periods: (periodsStr?.split("-") ?? []).filter(isStudyPeriod) };
    }
    return undefined;
  };
  const warningsOf = (round: PlannerRound): RoundWarning[] => {
    const clash = clashWith(round, plan);
    const ids = round.choices.filter((c) => c.kind === "exclusive").map((c) => c.id);
    const exclusive = plan.find((o) => !sameCourse(o, round) && o.choices.some((c) => ids.includes(c.id)));
    return [
      ...(clash ? [{ kind: "sameLectures" as const, name: clash.name, fixed: fixedSet.has(clash) }] : []),
      ...(exclusive ? [{ kind: "exclusive" as const, name: exclusive.name }] : []),
    ];
  };
  const sortVal = (r: PlannerRound) => (r.stats ? sortValueOf(r.stats, sort) : null);

  return {
    fixed,
    candidates,
    picked,
    plan,
    lanes,
    laneCards: lanes.map((l) => {
      const fixedIn = fixed.filter((r) => inLane(r, l));
      const pickedIn = picked.filter((r) => inLane(r, l));
      const laneRounds = [...fixedIn, ...pickedIn];
      return {
        lane: l,
        fixed: fixedIn,
        picked: pickedIn,
        credits: l === UNSCHEDULED ? null : creditsIn(laneRounds, l),
        clashing: laneRounds.some((r) => clashWith(r, laneRounds)),
      };
    }),
    lane,
    sort,
    dir,
    survey: surveyColumn(sort, survey),
    listed: (lane
      ? yearRounds.filter((r) => inLane(r, lane)).toSorted((a, b) => compareSortValues(sortVal(a), sortVal(b), dir) || byName(a, b))
      : []
    ).map((round) => {
      const isFixed = fixedSet.has(round);
      return {
        round,
        fixed: isFixed,
        picked: pickedSet.has(round.key) && !isFixed,
        elsewhere: isFixed ? undefined : elsewhereOf(round),
        warnings: warningsOf(round),
        picks: pickRules
          .filter(({ pick }) => round.choices.some((c) => c.id === pick.id))
          .map(({ marker, progress }) => ({ marker, done: progress.done })),
        marks: degreeRules.flatMap((rule) => {
          const amount = Math.max(...round.codes.map((code) => amountTowards(rule.requirement, { code, themes: round.themes })));
          return amount > 0 ? [{ ...rule, amount }] : [];
        }),
        admission: admissionRules.filter(({ rule }) => roundCounts(rule, round)).map(({ marker, met }) => ({ marker, done: met })),
      };
    }),
    planned: plan.reduce((sum, r) => sum + r.credits, 0),
    pendingCourses: plan.filter((r) => r.pending).length,
    pickRules,
    degreeRules,
    admissionRules,
    offered: new Set(plans.flatMap((p) => allCourses(p).map((c) => c.code))),
  };
}
export type ListedRound = ReturnType<typeof yearView>["listed"][number];
export type MarkedDegreeRule = ReturnType<typeof yearView>["degreeRules"][number];
export type MarkedAdmissionRule = ReturnType<typeof yearView>["admissionRules"][number];

/** Summary of a master's programme for comparison: tracks, compulsory courses/credits, and elective count. */
export function masterSummary(master: ProgrammePlan) {
  const courses = [...new Map(allCourses(master).map((c) => [c.code, c])).values()];
  const compulsory = plannedCourses([master], []);
  return {
    tracks: tracksOf(courses),
    compulsory,
    compulsoryCredits: tenths(compulsory.reduce((sum, c) => sum + c.credits, 0)),
    electives: courses.filter(isElective).length,
  };
}

/** Programmes matching every word of `query` in code or either language name, sorted by name. */
export function searchProgrammes<P extends Pick<ProgrammePlan, "code" | "name">>(
  programmes: readonly P[],
  names: Readonly<Record<string, InLanguage>>,
  query: string,
): P[] {
  const terms = words(query);
  return programmes
    .filter((p) => {
      const text = normalize(`${p.code} ${p.name} ${names[p.code]?.otherName ?? ""}`);
      return terms.every((term) => text.includes(term));
    })
    .toSorted(byName);
}
