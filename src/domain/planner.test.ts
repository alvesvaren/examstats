import { describe, expect, it } from "vitest";
import type { Clause, CourseRule } from "./eligibility.ts";
import type { SurveyAnswers } from "./evaluation.ts";
import {
  masterSummary,
  NO_TRACK,
  parsePlannerMemory,
  plannerCohort,
  plannerStep,
  resolvePlanner,
  searchProgrammes,
  togglePick,
  UNSCHEDULED,
  withLastProgramme,
  yearView,
  type Lane,
  type PlannerAction,
  type PlannerMemory,
  type PlannerSearch,
} from "./planner.ts";
import { studyYears, type PlanChoice, type PlanRequirement, type ProgrammePlan, type PublishedPlanInfo } from "./programme-plans.ts";
import { catalogCourse, grades, planCourse, planOf } from "./test-fixtures.ts";

const pickTwo: PlanChoice = { id: 1, kind: "pick", text: null, minCourses: 2, minCredits: null };
const pickCredits: PlanChoice = { id: 2, kind: "pick", text: null, minCourses: null, minCredits: 15 };
const onlyOne: PlanChoice = { id: 3, kind: "exclusive", text: null, minCourses: null, minCredits: null };
const RULE_NAMES = { X: "Diploma thesis" };

const stats = (code: string, passed: number, failed: number, surveyAnswers: SurveyAnswers = {}) =>
  catalogCourse(code, `${code} name`, {
    recentGrades: grades({ "3": passed, U: failed }),
    attemptsPerYear: passed + failed,
    surveyAnswers,
  });
const keys = (rounds: readonly { key: string }[]) => rounds.map((r) => r.key);
const listedKeys = (view: ReturnType<typeof yearView>) => keys(view.listed.map((l) => l.round));
const viewFor = (plans: [ProgrammePlan, ProgrammePlan?], number: number, input: Partial<Parameters<typeof yearView>[0]> = {}) => {
  const years = studyYears(plans[0], plans[1]);
  return yearView({
    years,
    current: years.find((y) => y.number === number) ?? { number, plan: plans[0], year: number },
    track: undefined,
    pickedKeys: [],
    otherPicks: [],
    stats: new Map(),
    ruleNames: RULE_NAMES,
    ...input,
  });
};
const admissionClause = (code: string, registration = false): Clause => {
  const rule: CourseRule = { kind: "course", codes: [code], name: code, registration };
  return { rule, met: false, have: 0, need: 1, held: [], late: [], offered: [], offeredLate: [], reach: "plans", withinPlans: rule };
};
const nav = (year: number, extra: Partial<PlannerSearch> = {}): PlannerSearch => ({
  start: 2024,
  year,
  master: "MPALG",
  track: undefined,
  period: undefined,
  picked: undefined,
  ...extra,
});
const last = (year: number, extra: Partial<NonNullable<PlannerMemory["last"]>> = {}) => ({
  programme: "TKITE",
  start: 2024,
  year,
  ...extra,
});

describe("yearView", () => {
  const mtsRule: PlanRequirement = { kind: "theme", theme: "mts", minCredits: 7.5 };
  const envRule: PlanRequirement = { kind: "theme", theme: "environment", minCredits: 7.5 };
  const scienceRule: PlanRequirement = { kind: "courses", courses: ["MVE055"], minCourses: 1 };
  const masterRule: PlanRequirement = { kind: "courses", courses: ["DAT600"], minCourses: 1 };
  const mts = [{ theme: "mts" as const, credits: 7.5 }];

  const programme = planOf(
    "TKITE",
    {
      1: [planCourse("TEK830", { rule: "O", themes: [{ theme: "environment", credits: 7.5 }] })],
      2: [
        planCourse("DAT100", { rule: "O", block: "A" }),
        planCourse("DAT200", { block: "A+" }),
        planCourse("DAT300", { periods: ["LP2"], choices: [1], themes: mts }),
        planCourse("DAT310", { periods: ["LP2"], choices: [1, 3] }),
        planCourse("DAT320", { periods: ["LP2"], choices: [3] }),
        planCourse("MVE055", { periods: ["LP3"] }),
      ],
      3: [
        planCourse("DAT400", { rule: "O" }),
        planCourse("DAT300", { choices: [1] }),
        planCourse("DAT500", { periods: ["LP2"], block: "B" }),
        planCourse("DAT510", { periods: ["LP2"], block: "B+" }),
      ],
    },
    { choices: [pickTwo, onlyOne], requirements: [envRule, mtsRule, scienceRule] },
  );
  const master = planOf("MPALG", { 1: [planCourse("DAT550", { rule: "O" }), planCourse("DAT600")] }, { requirements: [masterRule] });
  const viewOf = (number: number, input: Partial<Parameters<typeof yearView>[0]> = {}) => viewFor([programme, master], number, input);

  it("splits fixed vs candidates, opens first unfilled lane with candidates, lists fixed locked among candidates, and sorts/flips with nulls last", () => {
    const view = viewOf(2);
    expect(keys(view.fixed)).toEqual(["DAT100.LP1"]);
    expect(keys(view.candidates)).toEqual(["DAT200.LP1", "DAT300.LP2", "DAT310.LP2", "DAT320.LP2", "MVE055.LP3"]);
    expect([view.lanes, view.lane, view.sort, view.dir, view.survey, view.planned, view.pendingCourses]).toEqual([
      ["LP1", "LP2", "LP3"],
      "LP1",
      "rating",
      "desc",
      "overall",
      7.5,
      0,
    ]);
    expect(listedKeys(view)).toEqual(["DAT100.LP1", "DAT200.LP1"]);

    const byCode = new Map([
      ["DAT100", stats("DAT100", 1, 1)],
      ["DAT200", stats("DAT200", 3, 1)],
      ["DAT300", stats("DAT300", 3, 1, { overall: [0, 0, 1, 0, 0], workload: [0, 0, 0, 1, 0] })],
      ["DAT310", stats("DAT310", 1, 1, { overall: [0, 0, 0, 0, 1], workload: [0, 0, 1, 0, 0] })],
    ]);
    expect(
      viewOf(2, { period: "LP1", sort: "passRate", stats: byCode, pickedKeys: ["DAT200.LP1"] }).listed.map((l) => [
        l.round.key,
        l.fixed,
        l.picked,
      ]),
    ).toEqual([
      ["DAT200.LP1", false, true],
      ["DAT100.LP1", true, false],
    ]);
    expect(listedKeys(viewOf(2, { period: "LP2", sort: "passRate", stats: byCode }))).toEqual(["DAT300.LP2", "DAT310.LP2", "DAT320.LP2"]);
    expect(listedKeys(viewOf(2, { period: "LP2", sort: "passRate", dir: "asc", stats: byCode }))).toEqual([
      "DAT310.LP2",
      "DAT300.LP2",
      "DAT320.LP2",
    ]);
    const workload = viewOf(2, { period: "LP2", sort: "workload", stats: byCode });
    expect([workload.dir, workload.survey, listedKeys(workload)]).toEqual(["asc", "workload", ["DAT310.LP2", "DAT300.LP2", "DAT320.LP2"]]);
    expect(viewOf(2, { sort: "passRate", survey: "teaching" }).survey).toBe("teaching");
    expect(viewOf(2, { period: "LP4" }).lane).toBe("LP1");
  });

  it("handles theses (single/merged/multiple), duplicate compulsory rounds, tracks, multi-rule merging, and empty years", () => {
    const mergedThesis = viewFor(
      [
        planOf("T", {
          1: [
            planCourse("EDA322", { rule: "O" }),
            planCourse("DATX11", { periods: ["LP3", "LP4"], credits: 15, seats: 60, rule: "X" }),
            planCourse("EENX16", { periods: ["LP3", "LP4"], credits: 15, rule: "X" }),
          ],
        }),
      ],
      1,
      { stats: new Map([["DATX11", stats("DATX11", 9, 1)]]) },
    );
    expect(mergedThesis.fixed.map((r) => [r.key, r.name, r.codes, r.stats, r.seats])).toEqual([
      ["EDA322.LP1", "EDA322 name", ["EDA322"], undefined, null],
      ["DATX11.LP3-LP4", "Diploma thesis", ["DATX11", "EENX16"], undefined, null],
    ]);

    const singleThesis = viewFor(
      [planOf("T", { 1: [planCourse("DATX11", { periods: ["LP3", "LP4"], credits: 15, seats: 60, rule: "X" })] })],
      1,
    );
    expect(singleThesis.fixed.map((r) => [r.name, r.seats])).toEqual([["DATX11 name", 60]]);

    const multiThesisAndCompulsory = viewFor(
      [
        planOf("T", {
          1: [
            planCourse("EDA322", { periods: ["LP1"], rule: "O" }),
            planCourse("EDA322", { periods: ["LP3"], rule: "O" }),
            planCourse("DATX05", { periods: ["LP3", "LP4"], credits: 30, rule: "X" }),
            planCourse("EENX30", { periods: ["LP3", "LP4"], credits: 30, rule: "X" }),
            planCourse("DATX60", { periods: ["LP1", "LP2", "LP3", "LP4"], credits: 60, rule: "X" }),
          ],
        }),
      ],
      1,
    );
    expect(multiThesisAndCompulsory.fixed).toEqual([]);
    expect(multiThesisAndCompulsory.candidates.map((r) => [r.key, r.codes])).toEqual([
      ["EDA322.LP1", ["EDA322"]],
      ["EDA322.LP3", ["EDA322"]],
      ["DATX60.LP1-LP2-LP3-LP4", ["DATX60"]],
      ["DATX05.LP3-LP4", ["DATX05", "EENX30"]],
    ]);

    // Track filtering, strongest rule wins across tracks, choices inherited across rounds, and empty years.
    const multiTrack = planOf(
      "T",
      {
        1: [
          planCourse("TIF100", { track: "Maths" }),
          planCourse("TIF100", { track: "Physics", rule: "O" }),
          planCourse("TMV200", { track: "Maths" }),
          planCourse("TDA357", { periods: ["LP2"], choices: [3] }),
          planCourse("TDA357", { periods: ["LP3"] }),
        ],
      },
      { choices: [onlyOne] },
    );
    expect(keys(viewFor([multiTrack], 1).fixed)).toEqual(["TIF100.LP1"]);
    expect(keys(viewFor([multiTrack], 1, { track: "Physics" }).candidates)).toEqual(["TDA357.LP2", "TDA357.LP3"]);
    expect(
      viewFor([multiTrack], 1)
        .candidates.filter((r) => r.codes[0] === "TDA357")
        .map((r) => r.choices),
    ).toEqual([[onlyOne], [onlyOne]]);
    const empty = viewFor([planOf("EMPTY", { 1: [] })], 1);
    expect([empty.lane, empty.listed, empty.planned]).toEqual([undefined, [], 0]);
  });

  it("computes lane cards (multi-period credits, clashes, ignored keys), first-open-lane fallback, and warnings/elsewhere", () => {
    const view = viewOf(2, { pickedKeys: ["DAT200.LP1", "DAT310.LP2", "GONE.LP4"] });
    expect(
      view.laneCards.map(({ lane, fixed, picked, credits, clashing }) => [lane, keys(fixed), keys(picked), credits, clashing]),
    ).toEqual([
      ["LP1", ["DAT100.LP1"], ["DAT200.LP1"], 15, true],
      ["LP2", [], ["DAT310.LP2"], 7.5, false],
      ["LP3", [], [], 0, false],
    ]);
    expect([keys(view.picked), view.planned, view.lane]).toEqual([["DAT200.LP1", "DAT310.LP2"], 22.5, "LP2"]);

    // Multi-period credit split + multi-period clash + full-year lane fallback.
    const splitPlan = planOf("S", {
      1: [
        planCourse("A", { periods: ["LP1"], credits: 15, rule: "O" }),
        planCourse("LSP530", { periods: ["LP1", "LP2"], periodCredits: [3.5, 4], credits: 7.5, block: "C" }),
        planCourse("TEK571", { periods: ["LP2"], block: "C" }),
      ],
    });
    const splitView = viewFor([splitPlan], 1, { pickedKeys: ["LSP530.LP1-LP2"] });
    expect(splitView.laneCards.map((c) => [c.lane, c.credits])).toEqual([
      ["LP1", 18.5],
      ["LP2", 4],
    ]);
    expect(splitView.listed.map((l) => [l.round.key, l.warnings])).toEqual([
      ["LSP530.LP1-LP2", []],
      ["TEK571.LP2", [{ kind: "sameLectures", name: "LSP530 name", fixed: false }]],
    ]);
    const fullOnlyFixed = viewFor(
      [
        planOf("F", {
          1: [planCourse("A", { periods: ["LP1"], credits: 15, rule: "O" }), planCourse("B", { periods: ["LP3"], credits: 15, rule: "O" })],
        }),
      ],
      1,
    );
    expect(fullOnlyFixed.lane).toBe("LP1");

    // Warnings (fixed clash, picked clash, exclusive, none) and elsewhere (same year & other year).
    expect(viewOf(2).listed.map((l) => [l.round.key, l.warnings])).toEqual([
      ["DAT100.LP1", []],
      ["DAT200.LP1", [{ kind: "sameLectures", name: "DAT100 name", fixed: true }]],
    ]);
    expect(viewOf(3, { period: "LP2", pickedKeys: ["DAT500.LP2"] }).listed.map((l) => [l.round.key, l.warnings])).toEqual([
      ["DAT500.LP2", []],
      ["DAT510.LP2", [{ kind: "sameLectures", name: "DAT500 name", fixed: false }]],
    ]);
    expect(viewOf(2, { period: "LP2", pickedKeys: ["DAT310.LP2"] }).listed.map((l) => [l.round.key, l.warnings])).toEqual([
      ["DAT300.LP2", []],
      ["DAT310.LP2", []],
      ["DAT320.LP2", [{ kind: "exclusive", name: "DAT310 name" }]],
    ]);
    expect(viewOf(2, { period: "LP2" }).listed.flatMap((l) => l.warnings)).toEqual([]);

    const sameYearDup = planOf("D", { 1: [planCourse("TDA357", { periods: ["LP2"] }), planCourse("TDA357", { periods: ["LP3"] })] });
    expect(viewFor([sameYearDup], 1, { period: "LP3", pickedKeys: ["TDA357.LP2"] }).listed[0]?.elsewhere).toEqual({ periods: ["LP2"] });
    expect(
      viewOf(3, { period: "LP1", otherPicks: [{ number: 2, programme: "TKITE", year: 2, key: "DAT300.LP2" }] }).listed.map((l) => [
        l.round.key,
        l.picked,
        l.elsewhere,
      ]),
    ).toEqual([
      ["DAT300.LP1", false, { year: 2, periods: ["LP2"] }],
      ["DAT400.LP1", false, undefined],
    ]);
  });

  it("tracks degree rules (open requirements, partial theme credits, master-met kept), pick rules (courses/credits/cross-year), and marks", () => {
    // envRule is met by TKITE's own compulsory TEK830 so it is dropped; mtsRule, scienceRule, masterRule remain.
    const view = viewOf(2);
    expect(view.degreeRules).toEqual([
      { requirement: scienceRule, marker: 1, have: 0, need: 1, unit: "courses", done: false },
      { requirement: masterRule, marker: 2, have: 0, need: 1, unit: "courses", done: false },
      { requirement: mtsRule, marker: 3, have: 0, need: 7.5, unit: "credits", done: false },
    ]);
    expect(view.offered.has("DAT600") && view.offered.has("MVE055")).toBe(true);
    expect(viewOf(2, { pickedKeys: ["DAT300.LP2"] }).degreeRules[2]).toMatchObject({ have: 7.5, done: true });

    const cross = viewOf(3, {
      otherPicks: [
        { number: 2, programme: "TKITE", year: 2, key: "DAT300.LP2" },
        { number: 4, programme: "MPALG", year: 1, key: "DAT600.LP1" },
      ],
    });
    expect(cross.degreeRules.map((r) => r.done)).toEqual([false, true, true]);
    expect(viewOf(4).listed.map((l) => [l.round.key, l.marks.map((m) => m.requirement)])).toEqual([
      ["DAT550.LP1", []],
      ["DAT600.LP1", [masterRule]],
    ]);

    // Partial theme credits + master compulsory meeting bachelor's requirement stays visible as met.
    const partialProg = planOf(
      "TKITE",
      {
        1: [planCourse("DAT216", { rule: "O", themes: [{ theme: "mts", credits: 3 }] })],
        2: [
          planCourse("DAT257", { rule: "O", themes: [{ theme: "mts", credits: 1.5 }] }),
          planCourse("DAT510", { themes: [{ theme: "mts", credits: 3 }] }),
        ],
      },
      { requirements: [mtsRule] },
    );
    const partialMaster = planOf("MPSOF", { 1: [planCourse("TDA602", { rule: "O", themes: [{ theme: "mts", credits: 3 }] })] });
    expect(viewFor([partialProg], 2).degreeRules[0]).toMatchObject({ have: 4.5, need: 7.5, done: false });
    expect(viewFor([partialProg, partialMaster], 2).degreeRules[0]).toMatchObject({ have: 7.5, need: 7.5, done: true });

    // Pick progress in courses, credits, and cross-year membership outside the choice + marks on listed rounds.
    const picksPlan = planOf(
      "P",
      {
        1: [planCourse("TDA357")],
        2: [planCourse("TDA357", { choices: [1] }), planCourse("A", { choices: [1, 2] }), planCourse("B", { choices: [2] })],
      },
      { choices: [pickTwo, pickCredits] },
    );
    const pView = viewFor([picksPlan], 2, {
      pickedKeys: ["A.LP1", "B.LP1"],
      otherPicks: [{ number: 1, programme: "P", year: 1, key: "TDA357.LP1" }],
    });
    expect(pView.pickRules.map(({ pick, marker, progress }) => [pick.id, marker, progress])).toEqual([
      [1, 0, { have: 2, need: 2, unit: "courses", done: true }],
      [2, 1, { have: 15, need: 15, unit: "credits", done: true }],
    ]);
    expect(pView.listed.find((l) => l.round.key === "A.LP1")?.picks).toEqual([
      { marker: 0, done: true },
      { marker: 1, done: true },
    ]);
    expect(viewOf(2, { period: "LP2", pickedKeys: ["DAT300.LP2"] }).listed[0]?.marks).toEqual([
      expect.objectContaining({ requirement: mtsRule, done: true, amount: 7.5 }),
    ]);
  });

  it("marks admission rules only in years 1-3 where offered in time and reachable in plans", () => {
    const third = planOf("TKDAT", {
      2: [planCourse("TDA555", { rule: "O" })],
      3: [planCourse("LMA017"), planCourse("DAT566", { periods: ["LP4"] }), planCourse("DAT257", { periods: ["LP4"] })],
    });
    const m = planOf("MPAIN", { 1: [planCourse("DAT550", { rule: "O" })] });
    const admission = [
      admissionClause("LMA017"),
      admissionClause("DAT566"),
      admissionClause("DAT257", true),
      { ...admissionClause("LMA017"), reach: "outside" as const },
    ];
    const v = (year: number, period?: Lane) => viewFor([third, m], year, { admission, period });
    expect(v(3, "LP1").listed.map((l) => [l.round.key, l.admission])).toEqual([["LMA017.LP1", [{ marker: 0, done: false }]]]);
    expect(v(3, "LP4").listed.map((l) => [l.round.key, l.admission])).toEqual([
      ["DAT257.LP4", [{ marker: 1, done: false }]],
      ["DAT566.LP4", []],
    ]);
    expect(v(3).admissionRules.map((r) => [r.marker, r.rule])).toEqual([
      [0, admission[0]!.rule],
      [1, admission[2]!.rule],
    ]);
    expect([v(2).admissionRules, v(4).admissionRules]).toEqual([[], []]);
  });

  it("places pending courses in Unscheduled after all four regular study periods without credits", () => {
    const upcoming = planOf("MPNEW", {
      1: [
        planCourse("DAT550", { rule: "O" }),
        planCourse("new-ai-ethics", { rule: "O", periods: [], periodCredits: [], credits: 0, pending: true }),
        planCourse("new-ai-project", { periods: [], periodCredits: [], credits: 0, pending: true }),
      ],
    });
    const opened = viewFor([upcoming], 1);
    expect([opened.lanes, opened.lane]).toEqual([["LP1", "LP2", "LP3", "LP4", UNSCHEDULED], UNSCHEDULED]);
    expect(opened.listed.map((l) => [l.round.key, l.fixed])).toEqual([
      ["new-ai-ethics.", true],
      ["new-ai-project.", false],
    ]);
    const picked = viewFor([upcoming], 1, { pickedKeys: ["new-ai-project."] });
    expect(picked.laneCards.at(-1)).toMatchObject({ lane: UNSCHEDULED, credits: null, clashing: false });
    expect([picked.planned, picked.pendingCourses]).toEqual([7.5, 2]);
  });
});

describe("togglePick, masterSummary & searchProgrammes", () => {
  it("toggles picks and moves another round of the same course", () => {
    const lp2 = { key: "TDA357.LP2", codes: ["TDA357"] };
    const lp3 = { key: "TDA357.LP3", codes: ["TDA357"] };
    const other = { key: "DAT026.LP1", codes: ["DAT026"] };
    const all = [lp2, lp3, other];
    expect(togglePick(["DAT026.LP1"], lp2, all)).toEqual(["DAT026.LP1", "TDA357.LP2"]);
    expect(togglePick(["DAT026.LP1", "TDA357.LP2"], lp2, all)).toEqual(["DAT026.LP1"]);
    expect(togglePick(["TDA357.LP2", "DAT026.LP1"], lp3, all)).toEqual(["DAT026.LP1", "TDA357.LP3"]);
  });

  it("summarizes a master's programme and searches programmes across languages and accents", () => {
    const mpalg = planOf("MPALG", {
      1: [
        planCourse("TDA251", { rule: "O" }),
        planCourse("DAT060"),
        planCourse("DAT151", { track: "Languages" }),
        planCourse("TDA507", { rule: "O", track: "Algorithms" }),
      ],
      2: [planCourse("DAT060"), planCourse("DATX05", { rule: "X", credits: 30 })],
    });
    const summary = masterSummary(mpalg);
    expect({ ...summary, compulsory: summary.compulsory.map((c) => c.code) }).toEqual({
      tracks: ["Algorithms", "Languages"],
      compulsory: ["TDA251"],
      compulsoryCredits: 7.5,
      electives: 2,
    });
    const programmes = [
      { code: "TKITE", name: "Software Engineering" },
      { code: "TKDAT", name: "Computer Science and Engineering" },
      { code: "MPALG", name: "Computer Science - Algorithms, Languages and Logic" },
    ];
    const names = {
      TKITE: { name: "Software Engineering", otherName: "Informationsteknik, civilingenjör" },
      TKDAT: { name: "Computer Science and Engineering", otherName: "Datateknik, civilingenjör" },
    };
    const found = (q: string) => searchProgrammes(programmes, names, q).map((p) => p.code);
    expect([found("tkite"), found("computer science"), found("Informationsteknik"), found("civilingenjor data"), found(" ")]).toEqual([
      ["TKITE"],
      ["MPALG", "TKDAT"],
      ["TKITE"],
      ["TKDAT"],
      ["MPALG", "TKDAT", "TKITE"],
    ]);
  });
});

describe("planner state (memory, resolvePlanner, plannerStep)", () => {
  const TKITE = planOf(
    "TKITE",
    {
      1: [],
      2: [planCourse("DAT026")],
      3: [
        planCourse("TDA357", { periods: ["LP2"] }),
        planCourse("EDA344", { track: "AI" }),
        planCourse("TDA555", { periods: ["LP3"], track: "Web" }),
      ],
    },
    { masters: ["MPALG", "MPCSC"] },
  );
  const MPALG = planOf("MPALG", {
    1: [planCourse("DAT060"), planCourse("DAT061", { periods: ["LP2"], track: "Security" }), planCourse("DAT062", { track: "Algorithms" })],
    2: [planCourse("TDA352", { track: "Security" })],
  });
  const MPCSC = planOf("MPCSC", { 1: [planCourse("DAT450")] });
  const MPSEC = planOf("MPSEC", { 1: [planCourse("DAT510")] });
  const NAMES = {
    TKITE: { name: "Information technology", otherName: "Informationsteknik" },
    MPALG: { name: "Algorithms", otherName: "Algoritmer" },
  };
  const INFO: PublishedPlanInfo = {
    academicYear: "2026/2027",
    ruleNames: {},
    starts: { TKITE: [2023, 2024, 2025] },
    upcomingMasters: null,
  };
  const UPCOMING = {
    academicYear: "2027/2028",
    matrix: "https://example.com/matrix.pdf",
    accreditations: { TKITE: [{ code: "MPALG", specialisations: ["Security"] }] },
    masters: { MPALG: { courseList: "https://example.com/mpalg.pdf" } },
  };
  const MEMORY: PlannerMemory = {
    last: { programme: "TKITE", start: 2024, year: 3 },
    picks: { "TKITE.2": ["DAT026.LP1"], "TKITE.3": ["TDA357.LP2"], "MPALG.1": ["DAT060.LP1"] },
    masters: {},
    starts: {},
    tracks: {},
  };
  const WITH_MPALG: PlannerMemory = { ...MEMORY, masters: { TKITE: "MPALG" } };
  const resolve = (search: PlannerSearch, memory = MEMORY, info = INFO) =>
    resolvePlanner({
      search,
      memory,
      cohort: plannerCohort(info, search, memory),
      plans: [TKITE],
      masterPlans: [MPALG, MPCSC, MPSEC],
      names: NAMES,
    });
  const planned = (search: PlannerSearch, memory = MEMORY, info = INFO) => {
    const s = resolve(search, memory, info);
    if (s.kind !== "plan") throw new Error("Expected plan");
    return s;
  };

  it("parses memory with backwards defaults and updates last programme", () => {
    const full = {
      last: { programme: "TKITE", start: 2024, year: 3 },
      picks: { "TKITE.3": ["TDA357.LP2"] },
      masters: { TKITE: "MPALG" },
      starts: { TKITE: 2024 },
      tracks: { MPALG: "Security", TKITE: NO_TRACK },
    };
    const empty = { picks: {}, masters: {}, starts: {}, tracks: {} };
    expect(parsePlannerMemory(JSON.stringify(full))).toEqual(full);
    expect(parsePlannerMemory(JSON.stringify({ last: { programme: "TKITE" }, picks: { "TKITE.3": ["TDA357.LP2"] } }))).toEqual({
      last: { programme: "TKITE" },
      picks: { "TKITE.3": ["TDA357.LP2"] },
      masters: {},
      starts: {},
      tracks: {},
    });
    expect([parsePlannerMemory(null), parsePlannerMemory("bad"), parsePlannerMemory(JSON.stringify({ picks: [] }))]).toEqual([
      empty,
      empty,
      empty,
    ]);
    expect(withLastProgramme("TKDAT")({ ...MEMORY, last: { programme: "TKITE", start: 2024, year: 3, track: "AI" } })).toEqual({
      ...MEMORY,
      last: { programme: "TKDAT" },
    });
  });

  it("resolves search fallback, cohort precedence, masters, years, start prompt, picks, and upcoming masters", () => {
    expect(resolve({})).toEqual({ kind: "search", programmes: [TKITE], names: NAMES });
    expect(resolve({ programme: "NOPE" }).kind).toBe("search");
    expect(plannerCohort(INFO, { programme: "TKITE", start: 2024 }, { ...MEMORY, starts: { TKITE: 2023 } }).start).toBe(2024);
    expect(plannerCohort(INFO, { programme: "TKITE" }, { ...MEMORY, starts: { TKITE: 2023 } }).start).toBe(2023);
    expect(plannerCohort(INFO, { programme: "TKITE" }, { ...MEMORY, starts: { TKITE: 2019 } }).start).toBe(2025);

    expect(planned({ programme: "TKITE" }, WITH_MPALG)).toMatchObject({
      programme: TKITE,
      otherName: "Informationsteknik",
      master: MPALG,
      masterAccreditation: { specialisations: [], courseList: null },
      choosingStart: true,
    });
    expect(planned({ programme: "TKITE", start: 2024 }).choosingStart).toBe(false);
    expect(planned({ programme: "TKITE" }, { ...MEMORY, starts: { TKITE: 2023 } }).choosingStart).toBe(false);
    expect(planned({ programme: "TKITE" }, MEMORY, { ...INFO, starts: { TKITE: [2025] } }).choosingStart).toBe(false);
    expect(planned({ programme: "TKITE", master: "MPCSC" }, WITH_MPALG).years.map((y) => y.number)).toEqual([1, 2, 3, 4]);
    expect(planned({ programme: "TKITE", master: "MPSEC" }, { ...MEMORY, masters: { TKITE: "MPSEC" } })).toMatchObject({
      masters: [MPALG, MPCSC],
      master: undefined,
    });
    expect(planned({ programme: "TKITE", year: 4 })).toMatchObject({ choosingMaster: true, showsMasters: true, tracks: [] });
    expect(planned({ programme: "TKITE", year: 4, master: "MPALG" })).toMatchObject({
      choosingMaster: false,
      current: { number: 4, plan: MPALG, year: 1 },
    });
    expect([planned({ programme: "TKITE" }).current?.number, planned({ programme: "TKITE", year: 7 }).current?.number]).toEqual([1, 1]);

    // Picks: URL wins over memory; otherPicks skips unrelated programmes.
    const withOthers = { ...WITH_MPALG, picks: { ...WITH_MPALG.picks, "TKDAT.1": ["OTHER.LP1"], "MPCSC.1": ["OTHER.LP2"] } };
    expect(planned({ programme: "TKITE", year: 3, picked: ["EDA344.LP1"] }, withOthers)).toMatchObject({
      pickedKeys: ["EDA344.LP1"],
      otherPicks: [
        { number: 2, programme: "TKITE", year: 2, key: "DAT026.LP1" },
        { number: 4, programme: "MPALG", year: 1, key: "DAT060.LP1" },
      ],
      picks: [
        { number: 2, programme: "TKITE", year: 2, key: "DAT026.LP1" },
        { number: 4, programme: "MPALG", year: 1, key: "DAT060.LP1" },
        { number: 3, programme: "TKITE", year: 3, key: "EDA344.LP1" },
      ],
    });
    expect([planned({ programme: "TKITE", year: 3 }).pickedKeys, planned({ programme: "TKITE", year: 1 }).pickedKeys]).toEqual([
      ["TDA357.LP2"],
      [],
    ]);

    // Upcoming masters: restricted specialisations & courseList link only on master's years.
    const upInfo = { ...INFO, upcomingMasters: UPCOMING };
    const inMaster = planned({ programme: "TKITE", start: 2024, master: "MPALG", year: 4 }, MEMORY, upInfo);
    const inProg = planned({ programme: "TKITE", start: 2024, master: "MPALG", year: 3 }, MEMORY, upInfo);
    expect(inMaster).toMatchObject({
      masters: [MPALG],
      masterAccreditation: { specialisations: ["Security"], courseList: "https://example.com/mpalg.pdf" },
      tracks: ["Algorithms", "Security"],
      tracksWithoutDegree: ["Algorithms"],
      courseList: "https://example.com/mpalg.pdf",
    });
    expect(inProg).toMatchObject({ tracksWithoutDegree: [], courseList: null });
    expect(planned({ programme: "TKITE", master: "MPALG", year: 4 }).tracksWithoutDegree).toEqual([]);
  });

  it.each<[string, PlannerSearch, PlannerMemory, object]>([
    [
      "valid URL track",
      { programme: "TKITE", year: 3, track: "AI" },
      MEMORY,
      { tracks: ["AI", "Web"], track: "AI", choosingTrack: false, trackKind: "concentration" },
    ],
    ["year without tracks", { programme: "TKITE", year: 2 }, MEMORY, { tracks: [], track: undefined, choosingTrack: false }],
    [
      "master track remembered across years 4 and 5",
      { programme: "TKITE", year: 5 },
      { ...WITH_MPALG, tracks: { MPALG: "Security" } },
      { track: "Security", trackKind: "specialisation" },
    ],
    [
      "invalid URL track falls back to remembered",
      { programme: "TKITE", year: 3, track: "Nope" },
      { ...MEMORY, tracks: { TKITE: "Web" } },
      { track: "Web", choosingTrack: false },
    ],
    ["NO_TRACK in URL", { programme: "TKITE", year: 3, track: NO_TRACK }, MEMORY, { track: undefined, choosingTrack: false }],
    ["NO_TRACK remembered", { programme: "TKITE", year: 3 }, { ...MEMORY, tracks: { TKITE: NO_TRACK } }, { choosingTrack: false }],
    [
      "invalid track with none remembered asks",
      { programme: "TKITE", year: 3, track: "Nope" },
      MEMORY,
      { track: undefined, choosingTrack: true },
    ],
    [
      "programme and master tracks kept apart",
      { programme: "TKITE", year: 3, track: "AI" },
      { ...WITH_MPALG, tracks: { TKITE: "Web", MPALG: "Security" } },
      { programmeTrack: "AI", masterTrack: "Security" },
    ],
    [
      "master year keeps programme track",
      { programme: "TKITE", year: 4 },
      { ...WITH_MPALG, tracks: { TKITE: "Web", MPALG: "Security" } },
      { programmeTrack: "Web", masterTrack: "Security" },
    ],
    [
      "NO_TRACK programme track becomes undefined",
      { programme: "TKITE", year: 4 },
      { ...WITH_MPALG, tracks: { TKITE: NO_TRACK } },
      { programmeTrack: undefined },
    ],
  ])("resolvePlanner tracks: %s", (_, search, memory, expected) => {
    expect(planned(search, memory)).toMatchObject(expected);
  });

  const viewing = planned({ programme: "TKITE", start: 2024, year: 3, track: "AI", period: "LP2", picked: ["TDA357.LP2"] }, WITH_MPALG);
  const choosing = planned({ programme: "TKITE", start: 2024, year: 4, track: "AI", period: "LP2" });
  const stored: PlannerMemory = {
    ...MEMORY,
    picks: { ...MEMORY.picks, "TKDAT.3": ["EDA061.LP1"] },
    masters: { TKDAT: "MPCSC" },
    starts: { TKDAT: 2023 },
    tracks: { MPALG: "Security" },
  };

  it.each<[string, ReturnType<typeof planned>, PlannerAction, PlannerSearch, Partial<PlannerMemory> | null]>([
    [
      "showYear restores picks and clears track/period",
      viewing,
      { type: "showYear", year: 2 },
      nav(2, { picked: ["DAT026.LP1"] }),
      { last: last(2) },
    ],
    [
      "showYear into master year keeps master and restores picks",
      viewing,
      { type: "showYear", year: 4 },
      nav(4, { picked: ["DAT060.LP1"] }),
      { last: last(4) },
    ],
    ["showYear without remembered picks sets picked undefined", viewing, { type: "showYear", year: 1 }, nav(1), { last: last(1) }],
    [
      "showYear 4 without master opens master chooser",
      planned({ programme: "TKITE", start: 2024, year: 2 }),
      { type: "showYear", year: 4 },
      nav(4, { master: undefined }),
      { last: last(4) },
    ],
    [
      "showYear preserves remembered track across master years",
      planned({ programme: "TKITE", start: 2024, year: 4 }, { ...WITH_MPALG, tracks: { MPALG: "Security" } }),
      { type: "showYear", year: 5 },
      nav(5, { track: "Security" }),
      { last: last(5, { track: "Security" }) },
    ],
    [
      "showTrack stores track apart from other plans",
      viewing,
      { type: "showTrack", track: "Web" },
      { track: "Web" },
      { tracks: { MPALG: "Security", TKITE: "Web" }, last: last(3, { track: "Web" }) },
    ],
    [
      "showTrack NO_TRACK stores empty string and omits last.track",
      viewing,
      { type: "showTrack", track: NO_TRACK },
      { track: NO_TRACK },
      { tracks: { MPALG: "Security", TKITE: NO_TRACK }, last: last(3) },
    ],
    [
      "chooseMaster opens year 4 with remembered picks/track and keeps other programmes",
      planned({ programme: "TKITE", start: 2024, year: 4 }, { ...MEMORY, tracks: { MPALG: "Security" } }),
      { type: "chooseMaster", master: "MPALG" },
      nav(4, { track: "Security", picked: ["DAT060.LP1"] }),
      { masters: { TKDAT: "MPCSC", TKITE: "MPALG" }, last: last(4, { track: "Security" }) },
    ],
    [
      "chooseMaster without remembered picks sets picked undefined",
      choosing,
      { type: "chooseMaster", master: "MPCSC" },
      nav(4, { master: "MPCSC" }),
      { masters: { TKDAT: "MPCSC", TKITE: "MPCSC" }, last: last(4) },
    ],
    [
      "chooseMaster undefined forgets master while keeping its picks",
      viewing,
      { type: "chooseMaster", master: undefined },
      nav(4, { master: undefined }),
      { masters: { TKDAT: "MPCSC" }, picks: stored.picks, last: last(4) },
    ],
    [
      "showStart remembers start apart from other programmes and clears track/period",
      viewing,
      { type: "showStart", start: 2025 },
      { start: 2025, track: undefined, period: undefined },
      { starts: { TKDAT: 2023, TKITE: 2025 }, last: last(3, { start: 2025 }) },
    ],
    [
      "setPicks keeps period and applies to latest stored memory",
      viewing,
      { type: "setPicks", keys: ["TDA357.LP2", "TDA555.LP3"], period: "LP3" },
      { period: "LP3", picked: ["TDA357.LP2", "TDA555.LP3"] },
      { picks: { ...stored.picks, "TKITE.3": ["TDA357.LP2", "TDA555.LP3"] }, starts: { TKDAT: 2023 }, last: last(3, { track: "AI" }) },
    ],
    [
      "setPicks in master year stores under master's code",
      planned({ programme: "TKITE", start: 2024, year: 4, master: "MPALG" }),
      { type: "setPicks", keys: ["DAT060.LP1", "DAT061.LP2"], period: "LP2" },
      { period: "LP2", picked: ["DAT060.LP1", "DAT061.LP2"] },
      { picks: { ...stored.picks, "MPALG.1": ["DAT060.LP1", "DAT061.LP2"] }, last: last(4) },
    ],
    [
      "setPicks empty forgets the year without setting period",
      viewing,
      { type: "setPicks", keys: [] },
      { picked: undefined },
      { picks: { "TKITE.2": ["DAT026.LP1"], "MPALG.1": ["DAT060.LP1"], "TKDAT.3": ["EDA061.LP1"] }, last: last(3, { track: "AI" }) },
    ],
    [
      "view updates URL alone without touching memory",
      viewing,
      { type: "view", changes: { sort: "passRate", dir: undefined } },
      { sort: "passRate", dir: undefined },
      null,
    ],
  ])("plannerStep: %s", (_, state, action, search, memoryPatch) => {
    const step = plannerStep(state, action);
    expect(step.search).toStrictEqual(search);
    expect(step.remember?.(stored)).toEqual(memoryPatch ? { ...stored, ...memoryPatch } : undefined);
  });
});
