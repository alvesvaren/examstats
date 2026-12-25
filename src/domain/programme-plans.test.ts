import { describe, expect, it } from "vitest";
import {
  cohortOf,
  cohortPlans,
  courseYearSummary,
  placementsByCourse,
  plannedCourses,
  roundKey,
  roundOf,
  studyYears,
  type PlanChoice,
  type ProgrammePlan,
  type PublishedPlanInfo,
} from "./programme-plans.ts";
import { datedPlan, planCourse, planOf } from "./test-fixtures.ts";

const RULE_NAMES = { O: "Compulsory courses", V: "Elective courses", X: "Diploma thesis" };
const pickTwo: PlanChoice = { id: 1, kind: "pick", text: "Choose at least 2", minCourses: 2, minCredits: null };
const onlyOne: PlanChoice = { id: 2, kind: "exclusive", text: null, minCourses: null, minCredits: null };

const tkdat = planOf(
  "TKDAT",
  {
    3: [
      planCourse("TDA357", { periods: ["LP3"], block: "B+", choices: [1] }),
      planCourse("TDA357", { periods: ["LP2"], block: "D+", choices: [1] }),
      planCourse("DAT400", { periods: ["LP3", "LP4"], rule: "X" }),
      planCourse("EDA322", { periods: ["LP3"], rule: "O" }),
      planCourse("TMA001", { periods: ["LP3"], choices: [2] }),
      planCourse("TIF100", { periods: ["LP1"], track: "Physics" }),
      planCourse("TMV200", { periods: ["LP1"], track: "Maths" }),
    ],
  },
  { name: "Computer Science and Engineering", choices: [pickTwo, onlyOne] },
);
const tidal = planOf(
  "TIDAL",
  { 2: [planCourse("TDA357", { periods: ["LP2"], rule: "O", block: "D+", examiners: ["Jonas"], seats: 185 })] },
  { name: "Computer Engineering" },
);
const mpalg = planOf("MPALG", {
  1: [planCourse("TDA251", { periods: ["LP2"], rule: "O" }), planCourse("DAT060"), planCourse("DAT151")],
  2: [planCourse("DATX05", { periods: ["LP1", "LP2", "LP3", "LP4"], rule: "X" })],
});

describe("placementsByCourse, roundOf & courseYearSummary", () => {
  it("orders placements most required first with resolved choices and summarizes rounds, examiners, seats, and programmes", () => {
    expect(
      placementsByCourse([tkdat, tidal], RULE_NAMES)
        .get("TDA357")
        ?.map((p) => [p.programme, p.year, p.periods, p.choices]),
    ).toEqual([
      ["TIDAL", 2, ["LP2"], []],
      ["TKDAT", 3, ["LP2"], [pickTwo]],
      ["TKDAT", 3, ["LP3"], [pickTwo]],
    ]);
    const withExaminers: ProgrammePlan = {
      ...tkdat,
      years: [
        { year: 2, courses: [planCourse("TDA357", { periods: ["LP3"], examiners: ["Ana"] })] },
        {
          year: 3,
          courses: [
            planCourse("TDA357", { periods: ["LP2"], examiners: ["Jonas"], seats: 185, choices: [1] }),
            planCourse("TDA357", { periods: ["LP3"], examiners: ["Ana"], choices: [1] }),
          ],
        },
      ],
    };
    const placements = placementsByCourse([withExaminers, tidal], RULE_NAMES).get("TDA357")!;
    expect(courseYearSummary(placements, RULE_NAMES)).toEqual({
      rounds: [
        { periods: ["LP2"], examiners: ["Jonas"], seats: 185 },
        { periods: ["LP3"], examiners: ["Ana"], seats: null },
      ],
      requirements: [
        {
          requirement: { kind: "compulsory", rank: 0, label: "Compulsory" },
          programmes: [{ code: "TIDAL", name: "Computer Engineering", years: [2] }],
        },
        {
          requirement: { kind: "compulsoryElective", rank: 1, label: "Compulsory elective" },
          programmes: [{ code: "TKDAT", name: "Computer Science and Engineering", years: [3] }],
        },
        {
          requirement: { kind: "elective", rank: 2, label: "Elective" },
          programmes: [{ code: "TKDAT", name: "Computer Science and Engineering", years: [2] }],
        },
      ],
    });
  });

  it("matches rounds by study periods then block, returning null when missing or ambiguous", () => {
    const lp2 = { periods: ["LP2"] as const, block: "D+", examiners: ["Jonas"] };
    const lp3 = { periods: ["LP3"] as const, block: "B+", examiners: ["Ana"] };
    const lp3A = { ...lp3, block: "A", examiners: ["Other"] };
    expect(roundOf({ periods: ["LP3"], block: null }, [lp2, lp3])).toBe(lp3);
    expect(roundOf({ periods: ["LP3"], block: "A" }, [lp3, lp3A])).toBe(lp3A);
    expect(roundOf({ periods: ["LP1"], block: null }, [lp2, lp3])).toBeNull();
    expect(roundOf({ periods: ["LP3"], block: null }, [lp3, lp3A])).toBeNull();
  });
});

const num = (years: ReturnType<typeof studyYears>) => years.map(({ number, plan, year }) => [number, plan.code, year]);
const codes = (p: readonly ProgrammePlan[], picks: Parameters<typeof plannedCourses>[1], track?: string) =>
  plannedCourses(p, picks, track).map((c) => c.code);
const dated = (acYear: string, years: number[], extra = {}) =>
  datedPlan(acYear, "TKAUT", Object.fromEntries(years.map((y) => [y, [planCourse(`Y${y}.${acYear.slice(0, 4)}`)]])), extra);
const choice = (id: number): PlanChoice => ({ id, kind: "pick", text: null, minCourses: 1, minCredits: null });

describe("studyYears & plannedCourses", () => {
  it("numbers programme years and places master's programme in years 4-5", () => {
    expect(num(studyYears(tkdat))).toEqual([[3, "TKDAT", 3]]);
    expect(num(studyYears(planOf("TKDAT", { 1: [planCourse("DAT017")] }), mpalg))).toEqual([
      [1, "TKDAT", 1],
      [4, "MPALG", 1],
      [5, "MPALG", 2],
    ]);
  });

  it("collects compulsory (whole year + chosen track) and valid picks across plans, deduplicated by course", () => {
    const plan: ProgrammePlan = {
      ...tkdat,
      years: [{ year: 2, courses: [planCourse("DAT017", { rule: "O" }), planCourse("TDA357", { periods: ["LP2"] })] }, ...tkdat.years],
    };
    expect(codes([plan], [])).toEqual(["DAT017", "EDA322"]);
    const withTrack = planOf("T", { 1: [planCourse("TIF100", { rule: "O", track: "Physics" })] });
    expect([codes([withTrack], []), codes([withTrack], [], "Physics")]).toEqual([[], ["TIF100"]]);
    expect(
      codes(
        [plan],
        [
          { programme: "TKDAT", year: 2, key: roundKey("TDA357", ["LP2"]) },
          { programme: "TKDAT", year: 3, key: roundKey("TDA357", ["LP3"]) },
          { programme: "TKDAT", year: 3, key: roundKey("TMA001", ["LP3"]) },
        ],
      ),
    ).toEqual(["DAT017", "TDA357", "EDA322", "TMA001"]);
    expect(codes([plan], [{ programme: "TKDAT", year: 2, key: roundKey("TDA357", ["LP3"]) }])).toEqual(["DAT017", "EDA322"]);
    expect(
      codes(
        [plan, mpalg],
        [
          { programme: "MPALG", year: 1, key: roundKey("DAT060", ["LP1"]) },
          { programme: "TKDAT", year: 1, key: roundKey("DAT151", ["LP1"]) },
        ],
      ),
    ).toEqual(["DAT017", "EDA322", "TDA251", "DAT060"]);
  });
});

describe("cohortPlans & cohortOf", () => {
  it.each<[string, ReturnType<typeof dated>[], number, [number, string[]][]]>([
    [
      "takes each year from the academic year taken",
      [dated("2023/2024", [1, 2, 3]), dated("2024/2025", [1, 2, 3]), dated("2025/2026", [1, 2, 3])],
      2023,
      [
        [1, ["Y1.2023"]],
        [2, ["Y2.2024"]],
        [3, ["Y3.2025"]],
      ],
    ],
    [
      "follows newest plan for unplanned years",
      [dated("2024/2025", [1, 2, 3]), dated("2025/2026", [1, 2, 3])],
      2025,
      [
        [1, ["Y1.2025"]],
        [2, ["Y2.2025"]],
        [3, ["Y3.2025"]],
      ],
    ],
    [
      "falls back to newest earlier plan with that year",
      [dated("2024/2025", [1, 2, 3]), dated("2025/2026", [1, 3])],
      2024,
      [
        [1, ["Y1.2024"]],
        [2, ["Y2.2024"]],
        [3, ["Y3.2025"]],
      ],
    ],
  ])("cohortPlans %s", (_, plans, start, expected) => {
    expect(cohortPlans(plans, start)[0]?.years.map((y) => [y.year, y.courses.map((c) => c.code)])).toEqual(expected);
  });

  it("takes syllabus of start year, choices of used years, and skips programmes absent in start year", () => {
    const first = dated("2024/2025", [1], { masters: ["MPAME"], choices: [choice(1), choice(9)] });
    first.years[0]!.courses[0]!.choices = [1];
    const second = dated("2025/2026", [1, 2], { masters: ["MPAME", "MPCAS"], choices: [choice(2)] });
    second.years[1]!.courses[0]!.choices = [2];
    const [cohort] = cohortPlans([first, second], 2024);
    expect(cohort?.masters).toEqual(["MPAME"]);
    expect(cohort?.choices).toEqual([choice(1), choice(2)]);
    expect(cohort).not.toHaveProperty("academicYear");
    expect(cohortPlans([dated("2025/2026", [1])], 2024)).toEqual([]);
  });

  const info: PublishedPlanInfo = {
    academicYear: "2026/2027",
    ruleNames: {},
    starts: { TKAUT: [2021, 2022, 2023, 2024, 2025, 2026], MPNEW: [2026] },
    upcomingMasters: null,
  };
  const upcoming = { academicYear: "2027/2028", matrix: "https://example.com/m.xlsx", accreditations: {}, masters: {} };

  it.each<[string, typeof info, string | undefined, number | undefined, object]>([
    [
      "published master year",
      info,
      "TKAUT",
      2022,
      { start: 2022, masterStart: 2025, masterPlans: 2025, mastersPublished: true, upcomingMasters: null },
    ],
    [
      "unpublished without upcoming",
      info,
      "TKAUT",
      2024,
      { start: 2024, masterStart: 2027, masterPlans: 2026, mastersPublished: false, upcomingMasters: null },
    ],
    [
      "unpublished with upcoming",
      { ...info, upcomingMasters: upcoming },
      "TKAUT",
      2024,
      { masterPlans: 2027, mastersPublished: false, upcomingMasters: upcoming },
    ],
    [
      "later year with upcoming",
      { ...info, upcomingMasters: upcoming },
      "TKAUT",
      2026,
      { masterStart: 2029, masterPlans: 2027, upcomingMasters: upcoming },
    ],
    [
      "published ignores upcoming",
      { ...info, upcomingMasters: upcoming },
      "TKAUT",
      2022,
      { masterPlans: 2025, mastersPublished: true, upcomingMasters: null },
    ],
    ["invalid start falls back to newest", info, "MPNEW", 2022, { start: 2026 }],
    ["missing start/programme falls back", info, undefined, 2022, { start: 2026 }],
  ])("cohortOf: %s", (_, i, code, req, expected) => {
    expect(cohortOf(i, code, req)).toMatchObject(expected);
  });
});
