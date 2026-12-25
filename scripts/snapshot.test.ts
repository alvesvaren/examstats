import { describe, expect, it } from "vitest";
import type { Part, ResultsFile } from "../src/domain/course-stats.ts";
import { publishedEligibilitySchema, type EligibilityFile } from "../src/domain/eligibility.ts";
import type { EvaluationFile } from "../src/domain/evaluation.ts";
import type { ExamPapersFile } from "../src/domain/exam-papers.ts";
import type { NamesFile } from "../src/domain/names.ts";
import { publishedPlanSchema, type CoursePlacement, type ProgrammePlansFile } from "../src/domain/programme-plans.ts";
import { courseDetailSchema, snapshotSchema } from "../src/domain/snapshot.ts";
import { datedPlan, evalRound, grades, planCourse } from "../src/domain/test-fixtures.ts";
import type { UpcomingMastersFile } from "../src/domain/upcoming-masters.ts";
import { buildSnapshot, type SnapshotInputs } from "./snapshot.ts";

const TODAY = new Date("2026-11-21T12:00:00Z");
const FETCHED_AT = "2026-11-01T03:00:00.000Z";

const exam = (date: string, g: Parameters<typeof grades>[0]): Part => ({
  type: "Tentamen",
  code: "0106",
  sittings: [{ date, grades: grades(g) }],
});

const results: ResultsFile = {
  programmes: { TKITE: "Informationsteknik, civilingenjör", OLD: "Old programme" },
  courses: [
    { code: "TDA357", name: "Databaser", programme: "TKITE", parts: [exam("2026-03-20", { U: 10, "3": 20, "4": 10, "5": 5 })] },
    { code: "ABC123", name: "Gammal kurs", programme: null, parts: [exam("2022-01-10", { U: 1, "3": 2, "4": 3, "5": 4 })] },
    { code: "NEW001", name: "Ny kurs", programme: null, parts: [] },
    // Last offered in 2022/2023, with a later re-exam result.
    { code: "DAT405", name: "Introduktion till data science och AI", programme: null, parts: [exam("2025-09-16", { U: 1 })] },
  ],
};

const names: NamesFile = {
  programmes: {
    TKITE: { en: "Computer Science and Engineering", sv: "Informationsteknik" },
    MPALG: { en: "Computer science - algorithms, languages and logic", sv: "Datavetenskap" },
    NEWMP: { en: "", sv: "" },
  },
  courses: [
    { code: "TDA357", en: "Databases", sv: "Databaser", lastOffered: "2026/2027" },
    // A name Chalmers has in one language only leaves the other empty.
    { code: "NEW001", en: "New course", sv: "", lastOffered: "2026/2027" },
    { code: "DAT405", en: "Introduction to data science and AI", sv: "Introduktion till data science och AI", lastOffered: "2022/2023" },
    { code: "DAT700", en: "Advanced programming language theory", sv: "Avancerad programspråksteori", lastOffered: "2026/2027" },
  ],
};

const round = (code: string, year: number, periods: string | null, overall?: number[]) => ({
  code,
  ...evalRound(year, 5),
  periods,
  respondents: 50,
  answerCounts: overall ? { overall } : {},
});

const evaluations: EvaluationFile = {
  fetchedAt: FETCHED_AT,
  rounds: [
    round("TDA357", 2021, "LP2", [0, 0, 0, 0, 0]),
    round("TDA357", 2022, "LP2", [0, 0, 2, 2, 1]),
    round("TDA357", 2023, "LP2", [1, 0, 0, 0, 4]),
    round("TDA357", 2024, "LP2", [0, 0, 0, 2, 2]),
    round("TDA357", 2025, "LP1", [0, 0, 0, 0, 3]),
    round("TDA357", 2025, "LP2", [0, 0, 0, 0, 2]),
    // The newest survey year is the newest of any course.
    round("NEW001", 2026, null),
  ],
};

const planned = (code: string, overrides?: Parameters<typeof planCourse>[1]) =>
  planCourse(code, { name: `${code} as planned`, periods: ["LP2"], periodCredits: [7.5], ...overrides });

const plan = (code: string, academicYear: string, years: Record<number, ReturnType<typeof planCourse>[]>) =>
  datedPlan(academicYear, code, years, { name: `${code} as planned` });

const plans: ProgrammePlansFile = {
  academicYear: "2026/2027",
  ruleNames: { O: "Compulsory courses", V: "Elective courses" },
  programmes: [
    plan("TKITE", "2025/2026", { 1: [planned("TDA357", { rule: "O" })] }),
    plan("TKITE", "2026/2027", {
      1: [planned("ABC123", { rule: "O" })],
      2: [planned("TDA357", { examiners: ["Ada Examiner"], seats: 185 })],
    }),
    plan("MPALG", "2026/2027", {
      1: [
        planned("TDA357", { rule: "O", periods: ["LP3"], examiners: ["Grace Examiner"] }),
        planned("DAT700", { periods: ["LP4"], examiners: ["Alan Examiner"] }),
      ],
    }),
  ],
};

const upcomingFile = (academicYear: string): UpcomingMastersFile => ({
  academicYear,
  matrix: "https://example.com/matrix.xlsx",
  matrixUpdated: "2026-10-08",
  masters: [
    {
      code: "MPNEW",
      name: "New master",
      courseList: null,
      accreditations: [{ programme: "TKITE", degree: "engineering", specialisations: [] }],
      courses: [
        { name: "Databases", requirement: "compulsory", track: null, year: 1, preliminary: false },
        { name: "Unknown course", requirement: "elective", track: null, year: 1, preliminary: true },
      ],
    },
  ],
});

const eligibility: EligibilityFile = {
  academicYear: "2027/2028",
  source: "https://example.com/guide.pdf",
  masters: [
    {
      code: "MPALG",
      specialisation: null,
      entries: [
        {
          programme: "TKITE",
          path: null,
          admission: {
            kind: "courses",
            rule: { kind: "course", codes: ["TDA357", "TDA356"], name: "Databaser i guiden", registration: false },
          },
          recommended: [],
          corrections: [],
        },
      ],
      recommended: [],
    },
  ],
};

const paperUrl = (file: string) => `https://exams.example.com/${file}.pdf`;

const exams: ExamPapersFile = {
  papers: [
    { code: "GONE01", source: "first", date: "2020-01-10", kind: "exam", paper: paperUrl("gone"), solution: null },
    { code: "TDA357", source: "first", date: "2005-01-10", kind: "exam", paper: paperUrl("old"), solution: null },
    { code: "TDA357", source: "first", date: "2026-03-20", kind: "exam", paper: paperUrl("bare"), solution: null },
    { code: "TDA357", source: "second", date: "2026-03-20", kind: "exam", paper: paperUrl("solved"), solution: paperUrl("solved") },
  ],
};

const inputs = (upcoming: UpcomingMastersFile | null = null): SnapshotInputs => ({
  results,
  evaluations,
  plans,
  names,
  upcoming,
  eligibility,
  exams,
  sharedExams: { exams: [{ date: "2026-03-20", codes: ["DAT405", "TDA357"] }] },
});

const build = (upcoming?: UpcomingMastersFile | null) => buildSnapshot(inputs(upcoming), TODAY);
const built = build();
const summaryOf = (code: string, result = built) => result.index.courses.find((c) => c.code === code)!;
const detailOf = (code: string, result = built) => result.courses.find((c) => c.code === code)!;

const placement = (programme: string, overrides: Partial<CoursePlacement>): CoursePlacement => ({
  programme,
  programmeName: `${programme} as planned`,
  year: 1,
  credits: 7.5,
  periods: ["LP2"],
  periodCredits: [7.5],
  rule: "V",
  track: null,
  block: null,
  themes: [],
  examiners: [],
  modules: [],
  seats: null,
  choices: [],
  ...overrides,
});

describe("buildSnapshot", () => {
  it("writes only what the contract schemas accept, stamped and in results order", () => {
    for (const result of [built, build(upcomingFile("2027/2028"))]) {
      expect(snapshotSchema.parse(result.index)).toEqual(result.index);
      for (const course of result.courses) expect(courseDetailSchema.parse(course)).toEqual(course);
      for (const cohort of result.plans.values()) for (const p of cohort) expect(publishedPlanSchema.parse(p)).toEqual(p);
    }
    expect(built.index.generatedAt).toBe("2026-11-21T12:00:00.000Z");
    expect(built.index.evaluationsFetchedAt).toBe(FETCHED_AT);
    expect(built.index.courses.map((c) => c.code)).toEqual(["TDA357", "ABC123", "NEW001", "DAT405"]);
    expect(built.courses.map((c) => c.code)).toEqual(["TDA357", "ABC123", "NEW001", "DAT405"]);
  });

  it("resolves course, programme and syllabus metadata from names.json with results fallback", () => {
    expect(summaryOf("TDA357")).toMatchObject({ name: "Databases", swedishName: "Databaser" });
    expect(summaryOf("ABC123")).toMatchObject({ name: "Gammal kurs", swedishName: "Gammal kurs" });
    expect(summaryOf("NEW001")).toMatchObject({ name: "New course", swedishName: "Ny kurs" });
    expect(["TDA357", "NEW001", "ABC123"].map((code) => detailOf(code).hasSyllabus)).toEqual([true, true, false]);
    expect(built.index.programmes).toEqual({
      MPALG: { name: "Computer science - algorithms, languages and logic", swedishName: "Datavetenskap" },
      NEWMP: { name: "NEWMP", swedishName: "NEWMP" },
      OLD: { name: "Old programme", swedishName: "Old programme" },
      TKITE: { name: "Computer Science and Engineering", swedishName: "Informationsteknik" },
    });
  });

  it("deduplicates exam papers, shares them across co-examined courses, and counts them", () => {
    const solved = { date: "2026-03-20", kind: "exam", paper: paperUrl("solved"), solution: paperUrl("solved") };
    expect(detailOf("TDA357").papers).toEqual([solved, { date: "2005-01-10", kind: "exam", paper: paperUrl("old"), solution: null }]);
    expect(detailOf("DAT405").papers).toEqual([solved]);
    expect(detailOf("ABC123").papers).toEqual([]);
    expect(["TDA357", "ABC123"].map((code) => summaryOf(code).paperCount)).toEqual([2, 0]);
  });

  it("summarises survey rounds in the 3-year window, strips course code, and trends years with enough answers", () => {
    // Newest survey year is 2026, so 2024 and 2025 count while 2023 does not; 2021 has 0 answers and 2024 has 4 (< 5).
    expect(detailOf("TDA357").evaluations.map((r) => [r.academicYear, r.periods])).toEqual([
      [2025, "LP2"],
      [2025, "LP1"],
      [2024, "LP2"],
    ]);
    expect(summaryOf("TDA357")).toMatchObject({
      surveyAnswers: { overall: [0, 0, 0, 2, 7] },
      trend: [
        [2022, 3.8],
        [2023, 4.2],
        [2025, 5],
      ],
    });
    expect(detailOf("NEW001").evaluations).toEqual([
      { academicYear: 2026, periods: null, respondents: 50, answers: 5, minutes: null, means: {}, answerCounts: {} },
    ]);
    expect(detailOf("ABC123").evaluations).toEqual([]);
    expect(summaryOf("ABC123")).toMatchObject({ surveyAnswers: {}, trend: [] });
  });

  it("computes ended status and recent grades across offered, planned and discontinued courses", () => {
    expect(summaryOf("DAT405")).toMatchObject({ lastResult: "2025-09-16", ended: true });
    expect(summaryOf("TDA357")).toMatchObject({
      lastResult: "2026-03-20",
      ended: false,
      recentGrades: grades({ U: 10, "3": 20, "4": 10, "5": 5 }),
      attemptsPerYear: 45,
    });
    expect(summaryOf("ABC123")).toMatchObject({ lastResult: "2022-01-10", ended: false });
    expect(summaryOf("NEW001")).toMatchObject({ lastResult: null, ended: true });
  });

  describe("plans", () => {
    it("lists admitted start years, skipping years without a first-year plan", () => {
      expect(built.index.plans).toMatchObject({
        academicYear: "2026/2027",
        ruleNames: { O: "Compulsory courses", V: "Elective courses" },
        starts: { TKITE: [2025, 2026], MPALG: [2026] },
      });
      const phasingOut = {
        ...plans,
        programmes: [
          ...plans.programmes,
          plan("TKOLD", "2025/2026", { 1: [planned("TDA357", { rule: "O" })] }),
          plan("TKOLD", "2026/2027", { 2: [planned("TDA357", { rule: "O" })] }),
        ],
      };
      expect(buildSnapshot({ ...inputs(), plans: phasingOut }, TODAY).index.plans.starts).toEqual({
        TKITE: [2025, 2026],
        MPALG: [2026],
        TKOLD: [2025],
      });
    });

    it("places a course in this year's plans ordered most-required first and summarises periods and examiners", () => {
      expect(detailOf("TDA357").placements).toEqual([
        placement("MPALG", { year: 1, periods: ["LP3"], rule: "O", examiners: ["Grace Examiner"] }),
        placement("TKITE", { year: 2, periods: ["LP2"], rule: "V", examiners: ["Ada Examiner"], seats: 185 }),
      ]);
      expect(summaryOf("TDA357")).toMatchObject({ periods: ["LP2", "LP3"], examiners: ["Grace Examiner", "Ada Examiner"] });
      expect(summaryOf("ABC123")).toMatchObject({ periods: ["LP2"], examiners: [] });
      expect(summaryOf("NEW001")).toMatchObject({ periods: [], examiners: [] });
      expect(detailOf("NEW001").placements).toEqual([]);
    });

    it("publishes one bilingual plan file per start year", () => {
      const brief = (start: number) =>
        built.plans.get(start)!.map((p) => ({
          code: p.code,
          name: p.name,
          swedishName: p.swedishName,
          years: p.years.map((y) => y.courses.map((c) => [c.code, c.name, c.swedishName, c.rule])),
        }));
      expect([...built.plans.keys()]).toEqual([2025, 2026]);
      expect(brief(2025)).toEqual([
        {
          code: "TKITE",
          name: "Computer Science and Engineering",
          swedishName: "Informationsteknik",
          years: [[["TDA357", "Databases", "Databaser", "O"]], [["TDA357", "Databases", "Databaser", "V"]]],
        },
      ]);
      expect(brief(2026)).toEqual([
        {
          code: "TKITE",
          name: "Computer Science and Engineering",
          swedishName: "Informationsteknik",
          years: [[["ABC123", "ABC123 as planned", "ABC123 as planned", "O"]], [["TDA357", "Databases", "Databaser", "V"]]],
        },
        {
          code: "MPALG",
          name: "Computer science - algorithms, languages and logic",
          swedishName: "Datavetenskap",
          years: [
            [
              ["TDA357", "Databases", "Databaser", "O"],
              ["DAT700", "Advanced programming language theory", "Avancerad programspråksteori", "V"],
            ],
          ],
        },
      ]);
    });
  });

  describe("upcoming master's programmes and new courses", () => {
    const dat700 = {
      code: "DAT700",
      name: "Advanced programming language theory",
      swedishName: "Avancerad programspråksteori",
      periods: ["LP4"],
      examiners: ["Alan Examiner"],
      masters: [],
    };

    it("adds upcoming masters under their start year and retires them once plans catch up", () => {
      const { index, plans: published } = build(upcomingFile("2027/2028"));
      expect([...published.keys()]).toEqual([2025, 2026, 2027]);
      expect(published.get(2027)!.map(({ code, name, swedishName }) => ({ code, name, swedishName }))).toEqual([
        { code: "MPNEW", name: "New master", swedishName: "New master" },
      ]);
      expect(published.get(2027)![0]!.years.map((y) => y.courses.map((c) => [c.code, c.name, c.periods, c.rule, c.pending]))).toEqual([
        [
          ["TDA357", "Databases", ["LP2"], "O", undefined],
          ["TDA357", "Databases", ["LP3"], "O", undefined],
          ["new-unknown-course", "Unknown course", [], "V", true],
        ],
      ]);
      expect(index.plans.upcomingMasters).toEqual({
        academicYear: "2027/2028",
        matrix: "https://example.com/matrix.xlsx",
        accreditations: { TKITE: [{ code: "MPNEW", specialisations: [] }] },
        masters: { MPNEW: { courseList: null } },
      });
      expect(index.plans.starts).toEqual({ TKITE: [2025, 2026], MPALG: [2026] });

      for (const result of [built, build(upcomingFile("2026/2027"))]) {
        expect([...result.plans.keys()]).toEqual([2025, 2026]);
        expect(result.index.plans.upcomingMasters).toBeNull();
        expect(result.index.newCourses).toEqual([dat700]);
      }
    });

    it("lists new planned and upcoming courses once, skipping theses from upcoming course lists", () => {
      const file = upcomingFile("2027/2028");
      const second = { ...file.masters[0]!, code: "MPTWO", name: "Second master" };
      expect(build({ ...file, masters: [...file.masters, second] }).index.newCourses).toEqual([
        dat700,
        { code: null, name: "Unknown course", swedishName: "Unknown course", periods: [], examiners: [], masters: ["MPNEW", "MPTWO"] },
      ]);
      const thesis = { name: "Master’s thesis", requirement: "compulsory" as const, track: null, year: 2, preliminary: false };
      const withThesis = { ...file.masters[0]!, courses: [...file.masters[0]!.courses!, thesis] };
      expect(build({ ...file, masters: [withThesis] }).index.newCourses.map((c) => c.name)).toEqual([dat700.name, "Unknown course"]);
    });
  });

  it("publishes eligibility guide with chalmers.se names where available", () => {
    const published = publishedEligibilitySchema.parse(built.eligibility);
    expect(published.names).toEqual({ TDA357: { name: "Databases", swedishName: "Databaser" } });
    expect(published.masters).toEqual(eligibility.masters);
  });
});
