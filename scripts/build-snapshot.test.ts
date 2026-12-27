import { describe, expect, it } from "vitest";
import type { EvaluationFile } from "../src/domain/evaluation.ts";
import type { NamesFile } from "../src/domain/names.ts";
import { publishedPlanSchema, type DatedPlan, type PlanCourse, type ProgrammePlansFile } from "../src/domain/programme-plans.ts";
import type { Part, ResultsFile } from "../src/domain/course-stats.ts";
import type { ExaminersFile } from "../src/domain/examiners.ts";
import type { ExamPapersFile } from "../src/domain/exam-papers.ts";
import { publishedEligibilitySchema, type EligibilityFile } from "../src/domain/eligibility.ts";
import { courseDetailSchema, snapshotSchema } from "../src/domain/snapshot.ts";
import { datedPlan, evalRound, grades as makeGrades, planCourse as baseCourse } from "../src/domain/test-fixtures.ts";
import type { UpcomingMastersFile } from "../src/domain/upcoming-masters.ts";
import { buildSnapshot, type SnapshotInputs } from "./build-snapshot.ts";

const TODAY = new Date("2026-11-21T12:00:00Z");
const FETCHED_AT = "2026-11-01T03:00:00.000Z";

const exam = (date: string, counts: { U: number; "3": number; "4": number; "5": number }): Part => ({
  type: "Tentamen",
  code: "0106",
  sittings: [{ date, grades: makeGrades(counts) }],
});

const results: ResultsFile = {
  programmes: { TKITE: "Informationsteknik, civilingenjör", OLD: "Old programme" },
  courses: [
    { code: "TDA357", name: "Databaser", programme: "TKITE", parts: [exam("2026-03-20", { U: 10, "3": 20, "4": 10, "5": 5 })] },
    { code: "ABC123", name: "Gammal kurs", programme: null, parts: [exam("2022-01-10", { U: 1, "3": 2, "4": 3, "5": 4 })] },
    { code: "NEW001", name: "Ny kurs", programme: null, parts: [] },
    // Its last round was in 2022/2023, and a re-exam since gave a result.
    {
      code: "DAT405",
      name: "Introduktion till data science och AI",
      programme: null,
      parts: [exam("2025-09-16", { U: 1, "3": 0, "4": 0, "5": 0 })],
    },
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
    // A name Chalmers has in one language only has the other one empty.
    { code: "NEW001", en: "New course", sv: "", lastOffered: "2026/2027" },
    { code: "DAT405", en: "Introduction to data science and AI", sv: "Introduktion till data science och AI", lastOffered: "2022/2023" },
    { code: "DAT700", en: "Advanced programming language theory", sv: "Avancerad programspråksteori", lastOffered: "2026/2027" },
  ],
};

const overall = (...counts: number[]) => ({ overall: counts });

const round = (
  code: string,
  academicYear: number,
  periods: string | null,
  answerCounts: EvaluationFile["rounds"][number]["answerCounts"],
) => ({ code, ...evalRound({ academicYear, periods, answers: 5, answerCounts }) });

const evaluations: EvaluationFile = {
  fetchedAt: FETCHED_AT,
  rounds: [
    round("TDA357", 2021, "LP2", overall(0, 0, 0, 0, 0)),
    round("TDA357", 2022, "LP2", overall(0, 0, 2, 2, 1)),
    round("TDA357", 2023, "LP2", overall(1, 0, 0, 0, 4)),
    round("TDA357", 2024, "LP2", overall(0, 0, 0, 2, 2)),
    round("TDA357", 2025, "LP1", overall(0, 0, 0, 0, 3)),
    round("TDA357", 2025, "LP2", overall(0, 0, 0, 0, 2)),
    // The newest survey year is the newest of any course.
    round("NEW001", 2026, null, {}),
  ],
};

const planCourse = (code: string, overrides: Partial<PlanCourse> = {}): PlanCourse =>
  baseCourse(code, { name: `${code} as planned`, periods: ["LP2"], ...overrides });

const plan = (code: string, academicYear: string, years: DatedPlan["years"]): DatedPlan =>
  datedPlan(code, academicYear, years, { name: `${code} as planned` });

const plans: ProgrammePlansFile = {
  academicYear: "2026/2027",
  ruleNames: { O: "Compulsory courses", V: "Elective courses" },
  programmes: [
    plan("TKITE", "2025/2026", [{ year: 1, courses: [planCourse("TDA357", { rule: "O" })] }]),
    plan("TKITE", "2026/2027", [
      { year: 1, courses: [planCourse("ABC123", { rule: "O" })] },
      { year: 2, courses: [planCourse("TDA357", { examiners: ["Ada Examiner"], seats: 185 })] },
    ]),
    plan("MPALG", "2026/2027", [
      {
        year: 1,
        courses: [
          planCourse("TDA357", { rule: "O", periods: ["LP3"], examiners: ["Grace Examiner"] }),
          // A new course, which stats.ftek.se has no results for yet.
          planCourse("DAT700", { periods: ["LP4"], examiners: ["Alan Examiner"] }),
        ],
      },
    ]),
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

/** A guide that names TDA357, which chalmers.se names, and TDA356, its code before 2021/2022. */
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

/** Two sources have the exam of TDA357 in March 2026, and only the second one has its solutions. */
const exams: ExamPapersFile = {
  papers: [
    { code: "GONE01", source: "first", date: "2020-01-10", kind: "exam", paper: paperUrl("gone"), solution: null },
    { code: "TDA357", source: "first", date: "2005-01-10", kind: "exam", paper: paperUrl("old"), solution: null },
    { code: "TDA357", source: "first", date: "2026-03-20", kind: "exam", paper: paperUrl("bare"), solution: null },
    { code: "TDA357", source: "second", date: "2026-03-20", kind: "exam", paper: paperUrl("solved"), solution: paperUrl("solved") },
    { code: "TDA357", source: "second", date: null, kind: "mock-exam", variant: "1", paper: paperUrl("mock"), solution: null },
  ],
};

/** TDA357's round of LP3 in 2025/2026 lists its exam in March, and its round of LP2 has another examiner. */
const examiners: ExaminersFile = {
  courseYears: [
    {
      code: "TDA357",
      academicYear: 2025,
      rounds: [
        { periods: ["LP2"], exams: ["2026-01-14"], examiners: [{ names: ["Ada Examiner"] }] },
        { periods: ["LP3"], exams: ["2026-03-20"], examiners: [{ names: ["Grace Examiner"] }] },
      ],
    },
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
  examiners,
});

const build = (upcoming?: UpcomingMastersFile | null) => buildSnapshot(inputs(upcoming), TODAY);

const summaryOf = (code: string, upcoming?: UpcomingMastersFile | null) => build(upcoming).index.courses.find((c) => c.code === code)!;
const detailOf = (code: string) => build().courses.find((c) => c.code === code)!;

describe("buildSnapshot", () => {
  it("writes only what the contract schemas accept", () => {
    for (const upcoming of [null, upcomingFile("2027/2028")]) {
      const { index, courses, plans: published } = build(upcoming);
      expect(snapshotSchema.parse(index)).toEqual(index);
      for (const course of courses) expect(courseDetailSchema.parse(course)).toEqual(course);
      for (const cohort of published.values()) for (const p of cohort) expect(publishedPlanSchema.parse(p)).toEqual(p);
    }
  });

  it("stamps the date and the survey crawl time, and lists the courses in the order of the results", () => {
    const { index, courses } = build();
    expect(index.generatedAt).toBe("2026-11-21T12:00:00.000Z");
    expect(index.evaluationsFetchedAt).toBe(FETCHED_AT);
    expect(index.courses.map((c) => c.code)).toEqual(["TDA357", "ABC123", "NEW001", "DAT405"]);
    expect(courses.map((c) => c.code)).toEqual(["TDA357", "ABC123", "NEW001", "DAT405"]);
  });

  describe("course names", () => {
    it("takes both names from names.json", () => {
      expect(summaryOf("TDA357")).toMatchObject({ name: "Databases", swedishName: "Databaser" });
    });

    it("uses the name of the results in both languages for a course names.json lacks", () => {
      expect(summaryOf("ABC123")).toMatchObject({ name: "Gammal kurs", swedishName: "Gammal kurs" });
    });

    it("fills in an empty name from the name of the results", () => {
      expect(summaryOf("NEW001")).toMatchObject({ name: "New course", swedishName: "Ny kurs" });
    });
  });

  describe("syllabus", () => {
    it("says a course has a syllabus when names.json has it, whether or not a plan has it this year", () => {
      // NEW001 is in no plan, and ABC123 is in a plan of this year but not in names.json.
      expect(["TDA357", "NEW001", "ABC123"].map((code) => detailOf(code).hasSyllabus)).toEqual([true, true, false]);
    });
  });

  describe("exam papers", () => {
    it("lists a course's papers newest first, one per exam, from the source that has its solutions, and its mocks last", () => {
      expect(detailOf("TDA357").papers).toEqual([
        { date: "2026-03-20", kind: "exam", paper: paperUrl("solved"), solution: paperUrl("solved") },
        { date: "2005-01-10", kind: "exam", paper: paperUrl("old"), solution: null },
        { date: null, kind: "mock-exam", variant: "1", paper: paperUrl("mock"), solution: null },
      ]);
    });

    it("lists an exam for every course that sat it", () => {
      expect(detailOf("DAT405").papers).toEqual([
        { date: "2026-03-20", kind: "exam", paper: paperUrl("solved"), solution: paperUrl("solved") },
      ]);
    });

    it("has none for a course no source has", () => {
      expect(detailOf("ABC123").papers).toEqual([]);
    });

    it("counts a course's old exams and not its mocks in the course list, so other courses can say where there are more", () => {
      expect(["TDA357", "ABC123"].map((code) => summaryOf(code).paperCount)).toEqual([2, 0]);
    });
  });

  describe("exam examiners", () => {
    it("names the examiners of the days that a course has an exam or an old exam of", () => {
      expect(detailOf("TDA357").examExaminers).toEqual({ "2026-03-20": ["Grace Examiner"] });
    });

    it("leaves out the days of other examinations, such as labs and quizzes", () => {
      const [LAB_DAY, QUIZ_DAY] = ["2026-02-10", "2026-02-20"];
      const { courses } = buildSnapshot(
        {
          ...inputs(),
          results: {
            ...results,
            courses: results.courses.map((c) => ({
              ...c,
              parts: [...c.parts, { ...exam(LAB_DAY, { U: 0, "3": 1, "4": 0, "5": 0 }), type: "Laboration", code: "0206" }],
            })),
          },
          exams: {
            papers: [
              ...exams.papers,
              { code: "TDA357", source: "second", date: QUIZ_DAY, kind: "quiz", paper: paperUrl("quiz"), solution: null },
            ],
          },
          examiners: {
            courseYears: examiners.courseYears.map((year) => ({
              ...year,
              rounds: year.rounds.map((r) => ({ ...r, exams: [LAB_DAY, QUIZ_DAY, ...r.exams] })),
            })),
          },
        },
        TODAY,
      );
      expect(courses.find((c) => c.code === "TDA357")!.examExaminers).toEqual({ "2026-03-20": ["Grace Examiner"] });
    });

    it("has none for a course whose own rounds do not list the exam", () => {
      expect(detailOf("DAT405").examExaminers).toEqual({});
    });
  });

  describe("programme names", () => {
    it("takes the names.json name, then the results name, then the code, over every code in either file", () => {
      expect(build().index.programmes).toEqual({
        MPALG: { name: "Computer science - algorithms, languages and logic", swedishName: "Datavetenskap" },
        NEWMP: { name: "NEWMP", swedishName: "NEWMP" },
        OLD: { name: "Old programme", swedishName: "Old programme" },
        TKITE: { name: "Computer Science and Engineering", swedishName: "Informationsteknik" },
      });
    });
  });

  describe("survey rounds", () => {
    it("lists every round, and rates the course on those of the last three years up to the newest year of any course's surveys", () => {
      // The newest survey year is 2026, so the rounds of 2024 and 2025 count and the older ones do not.
      expect(detailOf("TDA357").evaluations.map((r) => [r.academicYear, r.periods, r.isRated])).toEqual([
        [2025, "LP2", true],
        [2025, "LP1", true],
        [2024, "LP2", true],
        [2023, "LP2", false],
        [2022, "LP2", false],
        [2021, "LP2", false],
      ]);
      expect(summaryOf("TDA357").surveyAnswers).toEqual({ overall: [0, 0, 0, 4, 19] });
    });

    it("leaves the course code out of a round", () => {
      expect(detailOf("NEW001").evaluations).toEqual([
        {
          academicYear: 2026,
          periods: null,
          respondents: 50,
          answers: 5,
          minutes: null,
          means: {},
          answerCounts: {},
          isRated: true,
          examiners: [],
        },
      ]);
    });

    it("names the examiners of each round in its study periods, and nobody when that is unknown", () => {
      expect(detailOf("TDA357").evaluations.map((r) => [r.academicYear, r.periods, r.examiners])).toEqual([
        [2025, "LP2", ["Ada Examiner"]],
        [2025, "LP1", []],
        [2024, "LP2", []],
        [2023, "LP2", []],
        [2022, "LP2", []],
        [2021, "LP2", []],
      ]);
    });

    it("keeps years before the last five out of the trend, but lists their rounds", () => {
      // The newest survey year is 2026.
      const old = round("TDA357", 2021, "LP3", overall(0, 0, 0, 0, 9));
      const { index, courses } = buildSnapshot(
        { ...inputs(), evaluations: { ...evaluations, rounds: [...evaluations.rounds, old] } },
        TODAY,
      );
      expect(index.courses.find((c) => c.code === "TDA357")!.trend.map(([year]) => year)).toEqual([2022, 2023, 2025]);
      expect(courses.find((c) => c.code === "TDA357")!.evaluations.map((r) => `${r.academicYear} ${r.periods}`)).toContain("2021 LP3");
    });

    it("has no rounds and no answers for a course without surveys", () => {
      expect(detailOf("ABC123").evaluations).toEqual([]);
      expect(summaryOf("ABC123")).toMatchObject({ surveyAnswers: {}, trend: [] });
    });

    it("trends the rating of every year with enough answers, rated or not", () => {
      // 2021 has no answers and 2024 has four, which is too few.
      expect(summaryOf("TDA357").trend).toEqual([
        [2022, 3.8],
        [2023, 4.2],
        [2025, 5],
      ]);
    });
  });

  describe("results", () => {
    it("ends a course that chalmers.se no longer offers, however recent its re-exams", () => {
      expect(summaryOf("DAT405")).toMatchObject({ lastResult: "2025-09-16", ended: true });
    });

    it("keeps a course that a plan has this year, however old its last result", () => {
      expect(summaryOf("TDA357")).toMatchObject({ lastResult: "2026-03-20", ended: false });
      expect(summaryOf("ABC123")).toMatchObject({ lastResult: "2022-01-10", ended: false });
    });

    it("ends a course that no plan has this year once it has had no results for 548 days", () => {
      expect(summaryOf("NEW001")).toMatchObject({ lastResult: null, ended: true });
    });

    it("sums the recent grades of the main part", () => {
      expect(summaryOf("TDA357")).toMatchObject({
        recentGrades: { U: 10, "3": 20, "4": 10, "5": 5, G: 0, VG: 0, TG: 0 },
        attemptsPerYear: 45,
      });
    });
  });

  describe("plans", () => {
    it("lists the start years of each programme, oldest first", () => {
      expect(build().index.plans).toMatchObject({
        academicYear: "2026/2027",
        ruleNames: { O: "Compulsory courses", V: "Elective courses" },
        starts: { TKITE: [2025, 2026], MPALG: [2026] },
      });
    });

    it("leaves out the years a programme plans no first year in, since it admitted no students then", () => {
      const phasingOut = {
        ...plans,
        programmes: [
          ...plans.programmes,
          plan("TKOLD", "2025/2026", [{ year: 1, courses: [planCourse("TDA357", { rule: "O" })] }]),
          plan("TKOLD", "2026/2027", [{ year: 2, courses: [planCourse("TDA357", { rule: "O" })] }]),
        ],
      };
      expect(buildSnapshot({ ...inputs(), plans: phasingOut }, TODAY).index.plans.starts).toEqual({
        TKITE: [2025, 2026],
        MPALG: [2026],
        TKOLD: [2025],
      });
    });

    it("places a course in this year's plans only, the most required first", () => {
      expect(detailOf("TDA357").placements).toEqual([
        {
          programme: "MPALG",
          programmeName: "MPALG as planned",
          year: 1,
          credits: 7.5,
          periods: ["LP3"],
          periodCredits: [7.5],
          rule: "O",
          track: null,
          block: null,
          themes: [],
          examiners: ["Grace Examiner"],
          modules: [],
          seats: null,
          choices: [],
        },
        {
          programme: "TKITE",
          programmeName: "TKITE as planned",
          year: 2,
          credits: 7.5,
          periods: ["LP2"],
          periodCredits: [7.5],
          rule: "V",
          track: null,
          block: null,
          themes: [],
          examiners: ["Ada Examiner"],
          modules: [],
          seats: 185,
          choices: [],
        },
      ]);
    });

    it("gives the periods and examiners of the course this year in the list", () => {
      expect(summaryOf("TDA357")).toMatchObject({ periods: ["LP2", "LP3"], examiners: ["Grace Examiner", "Ada Examiner"] });
      expect(summaryOf("ABC123")).toMatchObject({ periods: ["LP2"], examiners: [] });
      expect(summaryOf("NEW001")).toMatchObject({ periods: [], examiners: [] });
      expect(detailOf("NEW001").placements).toEqual([]);
    });

    it("publishes one file of plans per start year, named in both languages", () => {
      const brief = (start: number) =>
        build()
          .plans.get(start)!
          .map((p) => ({
            code: p.code,
            name: p.name,
            swedishName: p.swedishName,
            years: p.years.map((y) => y.courses.map((c) => [c.code, c.name, c.swedishName, c.rule])),
          }));
      expect([...build().plans.keys()]).toEqual([2025, 2026]);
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

  describe("upcoming master's programmes", () => {
    it("adds them under their start year while that year is later than the plans'", () => {
      const { index, plans: published } = build(upcomingFile("2027/2028"));
      expect([...published.keys()]).toEqual([2025, 2026, 2027]);
      expect(published.get(2027)!.map((p) => ({ code: p.code, name: p.name, swedishName: p.swedishName }))).toEqual([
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
      // Only programmes with plans of their own have start years.
      expect(index.plans.starts).toEqual({ TKITE: [2025, 2026], MPALG: [2026] });
    });

    it("retires them once the plans have their year", () => {
      const { index, plans: published } = build(upcomingFile("2026/2027"));
      expect([...published.keys()]).toEqual([2025, 2026]);
      expect(index.plans.upcomingMasters).toBeNull();
    });

    it("has none without a file", () => {
      const { index, plans: published } = build(null);
      expect([...published.keys()]).toEqual([2025, 2026]);
      expect(index.plans.upcomingMasters).toBeNull();
    });
  });

  describe("courses without results", () => {
    const dat700 = {
      code: "DAT700",
      name: "Advanced programming language theory",
      swedishName: "Avancerad programspråksteori",
      periods: ["LP4"],
      examiners: ["Alan Examiner"],
      masters: [],
    };

    it("lists the courses of this year's plans that have no results, with their names, study periods and examiners", () => {
      expect(build().index.newCourses).toEqual([dat700]);
    });

    it("adds each new course of the upcoming master's programmes once, with the programmes whose course lists name it", () => {
      const file = upcomingFile("2027/2028");
      const second = { ...file.masters[0]!, code: "MPTWO", name: "Second master" };
      expect(build({ ...file, masters: [...file.masters, second] }).index.newCourses).toEqual([
        dat700,
        { code: null, name: "Unknown course", swedishName: "Unknown course", periods: [], examiners: [], masters: ["MPNEW", "MPTWO"] },
      ]);
    });

    it("leaves out a thesis that only a course list names, since every master's programme lists one", () => {
      const file = upcomingFile("2027/2028");
      const master = file.masters[0]!;
      const thesis = { name: "Master’s thesis", requirement: "compulsory" as const, track: null, year: 2, preliminary: false };
      const withThesis = { ...master, courses: [...master.courses!, thesis] };
      expect(build({ ...file, masters: [withThesis] }).index.newCourses.map((c) => c.name)).toEqual([dat700.name, "Unknown course"]);
    });

    it("drops the new courses of the upcoming master's programmes once the plans have their year", () => {
      expect(build(upcomingFile("2026/2027")).index.newCourses).toEqual([dat700]);
    });
  });

  describe("eligibility guide", () => {
    it("names each course the guide names as chalmers.se does, and leaves a code chalmers.se no longer names to the guide's name", () => {
      const published = publishedEligibilitySchema.parse(build().eligibility);
      expect(published.names).toEqual({ TDA357: { name: "Databases", swedishName: "Databaser" } });
      expect(published.masters).toEqual(eligibility.masters);
    });
  });
});
