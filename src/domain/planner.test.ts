import { describe, expect, it } from "vitest";
import { toCatalogCourse } from "./catalog.ts";
import type { Clause, CourseRule } from "./eligibility.ts";
import type { SurveyAnswers } from "./evaluation.ts";
import { emptyCounts } from "./grades.ts";
import {
  creditsIn,
  exclusiveWith,
  findElsewhere,
  firstOpenLane,
  lanesOf,
  lectureClash,
  masterSummary,
  plannerYear,
  roundsIn,
  searchProgrammes,
  togglePick,
  UNSCHEDULED,
  yearView,
  type Lane,
} from "./planner.ts";
import {
  planCourseSchema,
  planYear,
  programmePlanSchema,
  studyYears,
  type PlanChoice,
  type PlanCourse,
  type PlanRequirement,
  type PlanRound,
  type ProgrammePlan,
  type StudyPeriod,
} from "./programme-plans.ts";

const pickTwo: PlanChoice = { id: 1, kind: "pick", text: null, minCourses: 2, minCredits: null };
const onlyOne: PlanChoice = { id: 3, kind: "exclusive", text: null, minCourses: null, minCredits: null };

/** A plan entry of 7.5 credits in LP1 under a rule, with the credits it gives in themes. */
const planCourse = (code: string, rule: string, themes: PlanCourse["themes"] = []): PlanCourse => ({
  code,
  name: `${code} name`,
  credits: 7.5,
  periods: ["LP1"],
  periodCredits: [7.5],
  rule,
  track: null,
  block: null,
  choices: [],
  themes,
  examiners: [],
  modules: [],
  seats: null,
});

const entry = (code: string, rule: string, overrides: Partial<PlanCourse> = {}) =>
  planCourseSchema.parse({ ...planCourse(code, rule), ...overrides });
const planOf = (code: string, years: Record<number, PlanCourse[]>, overrides: Partial<ProgrammePlan> = {}) =>
  programmePlanSchema.parse({
    code,
    name: code,
    choices: [],
    requirements: [],
    masters: [],
    prerequisites: [],
    years: Object.entries(years).map(([year, courses]) => ({ year: Number(year), courses })),
    ...overrides,
  });

const RULE_NAMES = { X: "Diploma thesis" };

interface RoundSpec extends Partial<Pick<PlanCourse, "credits" | "periodCredits" | "block" | "seats" | "pending">> {
  /** Chalmers' rule code. Elective by default. */
  rule?: string;
  choices?: PlanChoice[];
}

/** A 7.5 credit elective round in the given study periods, split evenly over them, as `planYear` makes it from a plan entry. */
const round = (code: string, periods: StudyPeriod[], { rule = "V", choices = [], ...overrides }: RoundSpec = {}): PlanRound => {
  const credits = overrides.credits ?? 7.5;
  const course = entry(code, rule, {
    credits,
    periods,
    periodCredits: periods.map(() => credits / periods.length),
    choices: choices.map((c) => c.id),
    ...overrides,
  });
  return planYear(planOf("TEST", { 1: [course] }, { choices }), 1, { ruleNames: RULE_NAMES }).rounds[0]!;
};

const stats = (code: string, passed: number, failed: number, surveyAnswers: SurveyAnswers = {}) =>
  toCatalogCourse({
    code,
    name: `${code} name`,
    swedishName: `${code} namn`,
    programme: null,
    recentGrades: { ...emptyCounts(), "3": passed, U: failed },
    attemptsPerYear: passed + failed,
    lastResult: null,
    ended: false,
    trend: [],
    surveyAnswers,
    periods: [],
    examiners: [],
    paperCount: 0,
  });

const keys = (rounds: readonly PlanRound[]) => rounds.map((r) => r.key);

describe("plannerYear", () => {
  const compulsory = round("EDA322", ["LP1"], { rule: "O" });
  const elective = round("TDA357", ["LP2"]);
  const thesis = (code: string, periods: StudyPeriod[], credits: number, seats: number | null = null) =>
    round(code, periods, { credits, seats, rule: "X" });

  it("fixes the compulsory rounds and leaves the rest to choose between, each with its course's results", () => {
    const results = new Map([["TDA357", stats("TDA357", 9, 1)]]);
    const { fixed, candidates } = plannerYear([compulsory, elective], results);

    expect(keys(fixed)).toEqual(["EDA322.LP1"]);
    expect(candidates.map((r) => [r.key, r.stats?.passRate])).toEqual([["TDA357.LP2", 0.9]]);
  });

  it("fixes the thesis when every thesis course fills the year alike, as one round under the rule's name with no seats", () => {
    const { fixed, candidates } = plannerYear(
      [compulsory, elective, thesis("DATX11", ["LP3", "LP4"], 15, 60), thesis("EENX16", ["LP3", "LP4"], 15)],
      new Map([["DATX11", stats("DATX11", 9, 1)]]),
    );

    expect(keys(candidates)).toEqual(["TDA357.LP2"]);
    expect(fixed.map((r) => [r.key, r.name, r.codes, r.stats, r.seats])).toEqual([
      ["EDA322.LP1", "EDA322 name", ["EDA322"], undefined, null],
      ["DATX11.LP3-LP4", "Diploma thesis", ["DATX11", "EENX16"], undefined, null],
    ]);
  });

  it("leaves the rounds of a compulsory course given twice to choose between, since a student takes it once", () => {
    const again = round("EDA322", ["LP3"], { rule: "O" });
    const { fixed, candidates } = plannerYear([compulsory, again, elective], new Map());

    expect(keys(fixed)).toEqual([]);
    expect(keys(candidates)).toEqual(["EDA322.LP1", "EDA322.LP3", "TDA357.LP2"]);
  });

  it("keeps a single thesis course under its own name, with its seats", () => {
    const { fixed } = plannerYear([thesis("DATX11", ["LP3", "LP4"], 15, 60)], new Map());
    expect(fixed.map((r) => [r.name, r.seats])).toEqual([["DATX11 name", 60]]);
  });

  it("leaves the thesis to choose when it can be done in several ways", () => {
    const { fixed, candidates } = plannerYear(
      [thesis("DATX05", ["LP3", "LP4"], 30), thesis("EENX30", ["LP3", "LP4"], 30), thesis("DATX60", ["LP1", "LP2", "LP3", "LP4"], 60)],
      new Map(),
    );

    expect(fixed).toEqual([]);
    expect(candidates.map((r) => [r.key, r.codes])).toEqual([
      ["DATX05.LP3-LP4", ["DATX05", "EENX30"]],
      ["DATX60.LP1-LP2-LP3-LP4", ["DATX60"]],
    ]);
  });
});

describe("creditsIn", () => {
  it("counts what each round gives in the study period, not the whole of a round that runs over several", () => {
    const plan = [round("DAT026", ["LP1"]), round("LSP530", ["LP1", "LP2"], { periodCredits: [3.5, 4] }), round("TDA357", ["LP3"])];

    expect(creditsIn(plan, "LP1")).toBe(11);
    expect(creditsIn(plan, "LP2")).toBe(4);
    expect(creditsIn(plan, "LP4")).toBe(0);
  });
});

describe("lanesOf and firstOpenLane", () => {
  const plan = [round("A", ["LP1"]), round("B", ["LP1"]), round("C", ["LP3", "LP4"])];
  const pending = round("new-ai-project", [], { credits: 0, pending: true });

  it("lists the study periods some round runs in, in calendar order", () => {
    expect(lanesOf(plan.toReversed())).toEqual(["LP1", "LP3", "LP4"]);
  });

  it("puts the rounds without study periods in a lane of their own, last", () => {
    expect(lanesOf([pending, ...plan])).toEqual(["LP1", "LP3", "LP4", UNSCHEDULED]);
  });

  it("keeps the lanes asked for, even without rounds in them", () => {
    expect(lanesOf([pending], ["LP1", "LP2"])).toEqual(["LP1", "LP2", UNSCHEDULED]);
  });

  it("starts in the first study period with room and courses to choose from", () => {
    const candidates = [round("D", ["LP2"]), round("E", ["LP3"]), pending];

    expect(firstOpenLane(["LP1", "LP2", "LP3"], plan, candidates)).toBe("LP2");
    expect(firstOpenLane(["LP1", "LP2", "LP3", UNSCHEDULED], [...plan, round("F", ["LP2"], { credits: 15 })], candidates)).toBe("LP3");
  });

  it("starts on the courses without study periods when no study period has courses to choose from", () => {
    expect(firstOpenLane(["LP1", "LP2", "LP3", "LP4", UNSCHEDULED], [], [pending])).toBe(UNSCHEDULED);
  });

  it("starts in the first lane with courses to choose from in a full year, or the first lane of all without any", () => {
    const full = [round("A", ["LP1"], { credits: 15 }), round("C", ["LP3"], { credits: 15 })];

    expect(firstOpenLane(["LP1", "LP3"], full, [round("E", ["LP3"])])).toBe("LP3");
    expect(firstOpenLane(["LP1", "LP3"], full, [])).toBe("LP1");
  });
});

describe("roundsIn", () => {
  const candidates = [round("NEW", ["LP3", "LP4"]), round("EASY", ["LP3"]), round("LIKED", ["LP3"]), round("EARLY", ["LP1"])].map((r) => ({
    ...r,
    stats: {
      EASY: stats("EASY", 9, 1, { overall: [0, 0, 1, 0, 0], workload: [0, 0, 0, 1, 0] }),
      LIKED: stats("LIKED", 5, 5, { overall: [0, 0, 0, 0, 1], workload: [0, 0, 1, 0, 0] }),
    }[r.codes[0]!],
  }));

  it("lists the rounds that run in the study period, the best first, with rounds without results last", () => {
    expect(keys(roundsIn(candidates, "LP3", "rating"))).toEqual(["LIKED.LP3", "EASY.LP3", "NEW.LP3-LP4"]);
    expect(keys(roundsIn(candidates, "LP3", "passRate"))).toEqual(["EASY.LP3", "LIKED.LP3", "NEW.LP3-LP4"]);
    expect(keys(roundsIn(candidates, "LP4", "rating"))).toEqual(["NEW.LP3-LP4"]);
  });

  it("lists the lightest workload first", () => {
    expect(keys(roundsIn(candidates, "LP3", "workload"))).toEqual(["LIKED.LP3", "EASY.LP3", "NEW.LP3-LP4"]);
  });

  it("flips the order and keeps rounds without results last", () => {
    expect(keys(roundsIn(candidates, "LP3", "rating", "asc"))).toEqual(["EASY.LP3", "LIKED.LP3", "NEW.LP3-LP4"]);
  });

  it("lists the rounds without study periods in the lane of their own", () => {
    const pending = { ...round("new-ai-project", [], { credits: 0, pending: true }), stats: undefined };
    expect(keys(roundsIn([...candidates, pending], UNSCHEDULED, "rating"))).toEqual(["new-ai-project."]);
  });
});

describe("togglePick", () => {
  const lp2 = round("TDA357", ["LP2"]);
  const lp3 = round("TDA357", ["LP3"]);
  const other = round("DAT026", ["LP1"]);
  const candidates = [lp2, lp3, other];

  it("adds a round and removes it again", () => {
    expect(togglePick(["DAT026.LP1"], lp2, candidates)).toEqual(["DAT026.LP1", "TDA357.LP2"]);
    expect(togglePick(["DAT026.LP1", "TDA357.LP2"], lp2, candidates)).toEqual(["DAT026.LP1"]);
  });

  it("moves a course when another of its rounds is added", () => {
    expect(togglePick(["TDA357.LP2", "DAT026.LP1"], lp3, candidates)).toEqual(["DAT026.LP1", "TDA357.LP3"]);
  });
});

describe("findElsewhere", () => {
  const lp2 = round("TDA357", ["LP2"]);
  const lp3 = round("TDA357", ["LP3"]);

  it("finds another round of the same course in the current year", () => {
    expect(findElsewhere(lp3, [lp2], [])).toEqual({ periods: ["LP2"] });
  });

  it("does not report elsewhere for the round that is picked itself", () => {
    expect(findElsewhere(lp2, [lp2], [])).toBeUndefined();
  });

  it("finds the course when picked in another year", () => {
    expect(findElsewhere(lp2, [], [{ number: 2, key: "TDA357.LP3" }])).toEqual({ year: 2, periods: ["LP3"] });
  });

  it("returns undefined when the course is not picked anywhere", () => {
    expect(findElsewhere(lp2, [], [{ number: 2, key: "DAT026.LP1" }])).toBeUndefined();
  });
});

describe("lectureClash", () => {
  const algorithms = round("TIN093", ["LP3"], { block: "A+" });

  it("finds a course in the same block and study period, a block with extra hours included", () => {
    const concurrency = round("TDA384", ["LP3"], { block: "A" });
    expect(lectureClash(concurrency, [round("DAT341", ["LP3"], { block: "B" }), algorithms])).toBe(algorithms);
  });

  it("finds none in another study period, without a block, or against the course's own other round", () => {
    expect(lectureClash(round("TDA384", ["LP1"], { block: "A" }), [algorithms])).toBeUndefined();
    expect(lectureClash(round("TDA553", ["LP3"]), [algorithms, round("DAT600", ["LP3"])])).toBeUndefined();
    expect(lectureClash(round("TIN093", ["LP3"], { block: "A" }), [algorithms])).toBeUndefined();
  });

  it("sees a clash in any study period two longer courses share", () => {
    const thesis = round("DATX11", ["LP3", "LP4"], { block: "C" });
    expect(lectureClash(round("TEK571", ["LP4"], { block: "C" }), [thesis])).toBe(thesis);
  });
});

describe("exclusiveWith", () => {
  it("finds the other course of a choice where only one counts", () => {
    const databases = round("TDA357", ["LP2"], { choices: [onlyOne] });
    const dataManagement = round("DAT335", ["LP3"], { choices: [onlyOne, pickTwo] });

    expect(exclusiveWith(dataManagement, [round("DAT026", ["LP1"], { choices: [pickTwo] }), databases])).toBe(databases);
    expect(exclusiveWith(round("DAT026", ["LP1"], { choices: [pickTwo] }), [dataManagement])).toBeUndefined();
  });
});

describe("masterSummary", () => {
  const mpalg: ProgrammePlan = {
    code: "MPALG",
    name: "Computer Science - Algorithms, Languages and Logic",
    choices: [],
    requirements: [],
    masters: [],
    prerequisites: [],
    years: [
      {
        year: 1,
        courses: [
          planCourse("TDA251", "O"),
          planCourse("DAT060", "V"),
          { ...planCourse("DAT151", "V"), track: "Languages" },
          { ...planCourse("TDA507", "O"), track: "Algorithms" },
        ],
      },
      { year: 2, courses: [planCourse("DAT060", "V"), { ...planCourse("DATX05", "X"), credits: 30 }] },
    ],
  };

  it("sums up the tracks, the courses every student takes, and the courses to choose, each once", () => {
    const { tracks, compulsory, compulsoryCredits, electives } = masterSummary(mpalg);
    expect({ tracks, compulsory: compulsory.map((c) => c.code), compulsoryCredits, electives }).toEqual({
      tracks: ["Algorithms", "Languages"],
      compulsory: ["TDA251"],
      compulsoryCredits: 7.5,
      electives: 2,
    });
  });
});

describe("searchProgrammes", () => {
  const programmes = [
    { code: "TKITE", name: "Software Engineering" },
    { code: "TKDAT", name: "Computer Science and Engineering" },
    { code: "MPALG", name: "Computer Science - Algorithms, Languages and Logic" },
  ];
  const names = {
    TKITE: { name: "Software Engineering", otherName: "Informationsteknik, civilingenjör" },
    TKDAT: { name: "Computer Science and Engineering", otherName: "Datateknik, civilingenjör" },
  };
  const found = (query: string) => searchProgrammes(programmes, names, query).map((p) => p.code);

  it("finds a programme by code, by name and by Swedish name, whatever the case and accents", () => {
    expect(found("tkite")).toEqual(["TKITE"]);
    expect(found("computer science")).toEqual(["MPALG", "TKDAT"]);
    expect(found("Informationsteknik")).toEqual(["TKITE"]);
    expect(found("civilingenjor data")).toEqual(["TKDAT"]);
  });

  it("lists every programme by name without a query", () => {
    expect(found(" ")).toEqual(["MPALG", "TKDAT", "TKITE"]);
  });
});

/** The progress towards each rule of the degree, its lists of courses before its themes. */
const progressOf = (view: ReturnType<typeof yearView>) => {
  const [scienceProgress, masterProgress, mtsProgress] = view.degreeRules;
  return { mts: mtsProgress, science: scienceProgress, master: masterProgress };
};
const listedKeys = (view: ReturnType<typeof yearView>) => keys(view.listed.map((l) => l.round));

/** A requirement for admission to a master's programme of one course, not met yet. */
function admissionClause(code: string, registration = false): Clause {
  const rule: CourseRule = { kind: "course", codes: [code], name: code, registration };
  return { rule, met: false, have: 0, need: 1, held: [], late: [], offered: [], offeredLate: [], reach: "plans", withinPlans: rule };
}
describe("yearView", () => {
  const mtsRule: PlanRequirement = { kind: "theme", theme: "mts", minCredits: 7.5 };
  const scienceRule: PlanRequirement = { kind: "courses", courses: ["MVE055"], minCourses: 1 };
  const masterRule: PlanRequirement = { kind: "courses", courses: ["DAT600"], minCourses: 1 };
  const mts = [{ theme: "mts", credits: 7.5 }] as const;

  const programme = planOf(
    "TKITE",
    {
      2: [
        entry("DAT100", "O", { block: "A" }),
        entry("DAT200", "V", { block: "A+" }),
        entry("DAT300", "V", { periods: ["LP2"], choices: [1], themes: [...mts] }),
        entry("DAT310", "V", { periods: ["LP2"], choices: [1, 3] }),
        entry("DAT320", "V", { periods: ["LP2"], choices: [3] }),
        entry("MVE055", "V", { periods: ["LP3"] }),
      ],
      3: [
        entry("DAT400", "O"),
        entry("DAT300", "V", { choices: [1] }),
        entry("DAT500", "V", { periods: ["LP2"], block: "B" }),
        entry("DAT510", "V", { periods: ["LP2"], block: "B+" }),
      ],
    },
    { choices: [pickTwo, onlyOne], requirements: [mtsRule, scienceRule] },
  );
  const master = planOf("MPALG", { 1: [entry("DAT550", "O"), entry("DAT600", "V")] }, { requirements: [masterRule] });

  const degree = studyYears(programme, master);
  const viewOf = (number: number, input: Partial<Parameters<typeof yearView>[0]> = {}) =>
    yearView({
      years: degree,
      current: degree.find((y) => y.number === number)!,
      track: undefined,
      pickedKeys: [],
      otherPicks: [],
      stats: new Map(),
      ruleNames: {},
      ...input,
    });
  it("splits the year into what every student takes and what to choose between, with the periods they run in", () => {
    const view = viewOf(2);

    expect(keys(view.fixed)).toEqual(["DAT100.LP1"]);
    expect(keys(view.candidates)).toEqual(["DAT200.LP1", "DAT300.LP2", "DAT310.LP2", "DAT320.LP2", "MVE055.LP3"]);
    expect(view.lanes).toEqual(["LP1", "LP2", "LP3"]);
    expect(view.planned).toBe(7.5);
    expect(view.pendingCourses).toBe(0);
  });

  it("lists the first study period the plan has room in, the best rated course first", () => {
    const view = viewOf(2);

    expect(view.lane).toBe("LP1");
    expect(view.sort).toBe("rating");
    expect(view.dir).toBe("desc");
    expect(view.survey).toBe("overall");
    expect(listedKeys(view)).toEqual(["DAT100.LP1", "DAT200.LP1"]);
  });

  it("lists what every student takes in the study period among the courses to choose, sorted with them and locked", () => {
    const byCode = new Map([
      ["DAT100", stats("DAT100", 1, 1)],
      ["DAT200", stats("DAT200", 3, 1)],
    ]);
    const view = viewOf(2, { period: "LP1", sort: "passRate", stats: byCode, pickedKeys: ["DAT200.LP1"] });

    expect(view.listed.map((l) => [l.round.key, l.fixed, l.picked])).toEqual([
      ["DAT200.LP1", false, true],
      ["DAT100.LP1", true, false],
    ]);
  });

  it("lists the study period asked for, ordered by the sort and its direction, with the courses without results last", () => {
    const byCode = new Map([
      ["DAT300", stats("DAT300", 3, 1)],
      ["DAT310", stats("DAT310", 1, 1)],
    ]);

    expect(listedKeys(viewOf(2, { period: "LP2", sort: "passRate", stats: byCode }))).toEqual(["DAT300.LP2", "DAT310.LP2", "DAT320.LP2"]);
    expect(listedKeys(viewOf(2, { period: "LP2", sort: "passRate", dir: "asc", stats: byCode }))).toEqual([
      "DAT310.LP2",
      "DAT300.LP2",
      "DAT320.LP2",
    ]);
  });

  it("shows the survey question sorted by, else the one picked, else the overall impression", () => {
    const workload = viewOf(2, { sort: "workload" });

    expect([workload.dir, workload.survey]).toEqual(["asc", "workload"]);
    expect(viewOf(2, { sort: "passRate", survey: "teaching" }).survey).toBe("teaching");
    expect(viewOf(2, { sort: "passRate" }).survey).toBe("overall");
  });

  it("falls back to the first open period when the one asked for has no courses", () => {
    expect(viewOf(2, { period: "LP4" }).lane).toBe("LP1");
  });

  it("has no period, and lists nothing, for a year without courses", () => {
    const years = studyYears(planOf("EMPTY", { 1: [] }));
    const view = yearView({ years, current: years[0]!, track: undefined, pickedKeys: [], otherPicks: [], stats: new Map(), ruleNames: {} });

    expect(view.lane).toBeUndefined();
    expect(view.listed).toEqual([]);
    expect(view.planned).toBe(0);
  });

  it("gives each study period its rounds, its credits, and whether two of them have lectures at the same times", () => {
    const view = viewOf(2, { pickedKeys: ["DAT200.LP1", "DAT310.LP2"] });

    expect(
      view.laneCards.map(({ lane, fixed, picked, credits, clashing }) => [lane, keys(fixed), keys(picked), credits, clashing]),
    ).toEqual([
      ["LP1", ["DAT100.LP1"], ["DAT200.LP1"], 15, true],
      ["LP2", [], ["DAT310.LP2"], 7.5, false],
      ["LP3", [], [], 0, false],
    ]);
  });

  it("counts the picked rounds in the plan and in the credits, and ignores keys the year does not have", () => {
    const view = viewOf(2, { pickedKeys: ["DAT310.LP2", "GONE.LP4"] });

    expect(keys(view.picked)).toEqual(["DAT310.LP2"]);
    expect(keys(view.plan)).toEqual(["DAT100.LP1", "DAT310.LP2"]);
    expect(view.planned).toBe(15);
  });

  describe("warnings", () => {
    it("warns about lectures at the same times as a course every student takes", () => {
      const listed = viewOf(2).listed.map((l) => [l.round.key, l.warnings]);

      expect(listed).toEqual([
        ["DAT100.LP1", []],
        ["DAT200.LP1", [{ kind: "sameLectures", name: "DAT100 name", fixed: true }]],
      ]);
    });

    it("warns about lectures at the same times as a picked course, which the student can drop", () => {
      const view = viewOf(3, { period: "LP2", pickedKeys: ["DAT500.LP2"] });

      expect(view.listed.map((l) => [l.round.key, l.warnings])).toEqual([
        ["DAT500.LP2", []],
        ["DAT510.LP2", [{ kind: "sameLectures", name: "DAT500 name", fixed: false }]],
      ]);
    });

    it("warns that only one of two courses in a choice counts, once the other is picked", () => {
      const view = viewOf(2, { period: "LP2", pickedKeys: ["DAT310.LP2"] });

      expect(view.listed.map((l) => [l.round.key, l.warnings])).toEqual([
        ["DAT300.LP2", []],
        ["DAT310.LP2", []],
        ["DAT320.LP2", [{ kind: "exclusive", name: "DAT310 name" }]],
      ]);
    });

    it("has none without picks that conflict", () => {
      expect(viewOf(2, { period: "LP2" }).listed.flatMap((l) => l.warnings)).toEqual([]);
    });
  });

  describe("degree rules", () => {
    it("asks for what the compulsory courses of the degree do not give, across every plan of the degree, numbered after the picks", () => {
      const view = viewOf(2);

      expect(view.degreeRules).toEqual([
        { requirement: scienceRule, marker: 1, have: 0, need: 1, unit: "courses", done: false },
        { requirement: masterRule, marker: 2, have: 0, need: 1, unit: "courses", done: false },
        { requirement: mtsRule, marker: 3, have: 0, need: 7.5, unit: "credits", done: false },
      ]);
      expect([...view.offered].toSorted()).toEqual(
        ["DAT100", "DAT200", "DAT300", "DAT310", "DAT320", "MVE055", "DAT400", "DAT500", "DAT510", "DAT550", "DAT600"].toSorted(),
      );
    });

    it("counts a pick of the year shown towards the rules", () => {
      const view = viewOf(2, { pickedKeys: ["DAT300.LP2"] });

      expect(progressOf(view).mts).toEqual({ requirement: mtsRule, marker: 3, have: 7.5, need: 7.5, unit: "credits", done: true });
    });

    it("counts the picks of the other years of study, in the programme and in its master's programme", () => {
      const view = viewOf(3, {
        otherPicks: [
          { number: 2, programme: "TKITE", year: 2, key: "DAT300.LP2" },
          { number: 4, programme: "MPALG", year: 1, key: "DAT600.LP1" },
        ],
      });

      expect(progressOf(view).mts?.done).toBe(true);
      expect(progressOf(view).master?.done).toBe(true);
      expect(progressOf(view).science?.done).toBe(false);
    });

    it("counts how far the picks of every year go towards a choice that asks for some of the year's courses", () => {
      const none = viewOf(2);
      const one = viewOf(2, { pickedKeys: ["DAT300.LP2"] });
      const both = viewOf(2, { pickedKeys: ["DAT300.LP2", "DAT310.LP2"] });
      const inOtherYear = viewOf(3, { otherPicks: [{ number: 2, programme: "TKITE", year: 2, key: "DAT310.LP2" }] });

      expect(none.pickRules).toEqual([{ pick: pickTwo, marker: 0, progress: { have: 0, need: 2, unit: "courses", done: false } }]);
      expect(one.pickRules[0]?.progress).toEqual({ have: 1, need: 2, unit: "courses", done: false });
      expect(both.pickRules[0]?.progress).toEqual({ have: 2, need: 2, unit: "courses", done: true });
      expect(inOtherYear.pickRules[0]?.progress).toEqual({ have: 1, need: 2, unit: "courses", done: false });
    });
  });

  describe("marks", () => {
    it("marks what each course gives towards the rules, in the unit of each rule", () => {
      const lp2 = viewOf(2, { period: "LP2" }).listed.map((l) => [l.round.key, l.marks]);
      const lp3 = viewOf(2, { period: "LP3" }).listed.map((l) => [l.round.key, l.marks]);

      expect(lp2).toEqual([
        ["DAT300.LP2", [{ requirement: mtsRule, marker: 3, have: 0, need: 7.5, unit: "credits", done: false, amount: 7.5 }]],
        ["DAT310.LP2", []],
        ["DAT320.LP2", []],
      ]);
      expect(lp3).toEqual([
        ["MVE055.LP3", [{ requirement: scienceRule, marker: 1, have: 0, need: 1, unit: "courses", done: false, amount: 1 }]],
      ]);
    });

    it("marks a course towards a rule the plan has met as done", () => {
      const view = viewOf(2, { period: "LP2", pickedKeys: ["DAT300.LP2"] });

      expect(view.listed[0]?.marks.map(({ requirement, done, amount }) => ({ requirement, done, amount }))).toEqual([
        { requirement: mtsRule, done: true, amount: 7.5 },
      ]);
    });

    it("marks the courses of each pick of the year with that pick's marker, done once the plan has enough of them", () => {
      const pickOne: PlanChoice = { id: 2, kind: "pick", text: null, minCourses: 1, minCredits: null };
      const twoPicks = planOf(
        "TWO",
        {
          1: [entry("DAT700", "V", { choices: [1] }), entry("DAT710", "V", { choices: [2] }), entry("DAT720", "V", { choices: [1, 2, 3] })],
        },
        { choices: [pickTwo, pickOne, onlyOne] },
      );
      const years = studyYears(twoPicks);
      const view = yearView({
        years,
        current: years[0]!,
        track: undefined,
        pickedKeys: ["DAT710.LP1"],
        otherPicks: [],
        stats: new Map(),
        ruleNames: {},
      });

      expect(view.pickRules.map(({ pick, marker }) => [pick.id, marker])).toEqual([
        [1, 0],
        [2, 1],
      ]);
      expect(view.listed.map((l) => [l.round.key, l.picks])).toEqual([
        ["DAT700.LP1", [{ marker: 0, done: false }]],
        ["DAT710.LP1", [{ marker: 1, done: true }]],
        [
          "DAT720.LP1",
          [
            { marker: 0, done: false },
            { marker: 1, done: true },
          ],
        ],
      ]);
    });

    describe("admission", () => {
      const third = planOf("TKDAT", {
        2: [entry("TDA555", "O")],
        3: [entry("LMA017", "V"), entry("DAT566", "V", { periods: ["LP4"] }), entry("DAT257", "V", { periods: ["LP4"] })],
      });
      const years = studyYears(third, planOf("MPAIN", { 1: [entry("DAT550", "O")] }));
      const admission = [admissionClause("LMA017"), admissionClause("DAT566"), admissionClause("DAT257", true)];
      const view = (number: number, period?: Lane) =>
        yearView({
          years,
          current: years.find((y) => y.number === number)!,
          track: undefined,
          pickedKeys: [],
          otherPicks: [],
          stats: new Map(),
          ruleNames: {},
          admission,
          period,
        });

      it("marks the courses that count by the application in April, so none of study period 4 of year 3 but one that only needs a registration", () => {
        expect(view(3, "LP1").listed.map((l) => [l.round.key, l.admission])).toEqual([["LMA017.LP1", [{ marker: 0, done: false }]]]);
        expect(view(3, "LP4").listed.map((l) => [l.round.key, l.admission])).toEqual([
          ["DAT257.LP4", [{ marker: 1, done: false }]],
          ["DAT566.LP4", []],
        ]);
      });

      it("shows a requirement only in a year with courses that meet it in time, so that each has courses with its marker", () => {
        expect(view(3).admissionRules.map((r) => [r.marker, r.rule])).toEqual([
          [0, admission[0]!.rule],
          [1, admission[2]!.rule],
        ]);
        expect(view(2).admissionRules).toEqual([]);
      });

      it("leaves out a requirement the plans cannot meet, though a course of the year counts towards it", () => {
        const outside: Clause = { ...admissionClause("LMA017"), reach: "outside" };
        const current = years.find((y) => y.number === 3)!;
        const shown = yearView({
          years,
          current,
          track: undefined,
          pickedKeys: [],
          otherPicks: [],
          stats: new Map(),
          ruleNames: {},
          admission: [outside],
        });
        expect(shown.admissionRules).toEqual([]);
      });

      it("leaves the requirements out of the master's programme's years, which admission does not count", () => {
        expect(view(4).admissionRules).toEqual([]);
      });
    });

    it("marks the courses of a master's programme's year towards the master's rule", () => {
      const view = viewOf(4);

      expect(view.listed.map((l) => [l.round.key, l.marks.map((m) => m.requirement)])).toEqual([
        ["DAT550.LP1", []],
        ["DAT600.LP1", [masterRule]],
      ]);
    });
  });

  it("shows where another round of a course is: in another study period, or in another year of study", () => {
    const inThisYear = viewOf(3, { period: "LP1", pickedKeys: ["DAT300.LP1"] });
    const inOtherYear = viewOf(3, { period: "LP1", otherPicks: [{ number: 2, programme: "TKITE", year: 2, key: "DAT300.LP2" }] });

    expect(inThisYear.listed.map((l) => [l.round.key, l.picked, l.elsewhere])).toEqual([
      ["DAT300.LP1", true, undefined],
      ["DAT400.LP1", false, undefined],
    ]);
    expect(inOtherYear.listed.map((l) => [l.round.key, l.picked, l.elsewhere])).toEqual([
      ["DAT300.LP1", false, { year: 2, periods: ["LP2"] }],
      ["DAT400.LP1", false, undefined],
    ]);
  });

  describe("courses whose study periods are not known yet", () => {
    const upcoming = planOf("MPNEW", {
      1: [
        entry("DAT550", "O"),
        entry("new-ai-ethics", "O", { periods: [], periodCredits: [], credits: 0, pending: true }),
        entry("new-ai-project", "V", { periods: [], periodCredits: [], credits: 0, pending: true }),
      ],
    });
    const years = studyYears(upcoming);
    const view = (input: Partial<Parameters<typeof yearView>[0]> = {}) =>
      yearView({ years, current: years[0]!, track: undefined, pickedKeys: [], otherPicks: [], stats: new Map(), ruleNames: {}, ...input });

    it("shows every regular study period, and a lane of their own after them", () => {
      expect(view().lanes).toEqual(["LP1", "LP2", "LP3", "LP4", UNSCHEDULED]);
    });

    it("opens on them when no study period has courses to choose from, listing what every student takes first", () => {
      const opened = view();

      expect(opened.lane).toBe(UNSCHEDULED);
      expect(opened.listed.map((l) => [l.round.key, l.fixed])).toEqual([
        ["new-ai-ethics.", true],
        ["new-ai-project.", false],
      ]);
    });

    it("counts them in their own lane without credits, and counts how many the plan holds", () => {
      const picked = view({ pickedKeys: ["new-ai-project."] });

      expect(picked.laneCards.at(-1)).toEqual({
        lane: UNSCHEDULED,
        fixed: [expect.objectContaining({ key: "new-ai-ethics." })],
        picked: [expect.objectContaining({ key: "new-ai-project." })],
        credits: null,
        clashing: false,
      });
      expect(picked.planned).toBe(7.5);
      expect(picked.pendingCourses).toBe(2);
    });
  });
});
