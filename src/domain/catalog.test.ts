import { describe, expect, it } from "vitest";
import {
  defaultSortDir,
  examinerNamed,
  exactMatch,
  matchExaminers,
  matchProgrammes,
  periodsThisYear,
  queryCourses,
  queryNewCourses,
  surveyColumn,
  toCatalog,
  toCatalogCourse,
  trendDelta,
} from "./catalog.ts";
import type { TrendPoint } from "./evaluation.ts";
import type { UpcomingMasters } from "./programme-plans.ts";
import type { NewCourse } from "./snapshot.ts";
import { catalogCourse, grades } from "./test-fixtures.ts";

const courses = [
  catalogCourse("TMV165", "Linjär algebra", {
    programme: "TKMAS",
    attemptsPerYear: 50,
    recentGrades: grades({ U: 1, "3": 1 }),
    periods: ["LP1"],
    examiners: ["Åsa Lindqvist"],
  }),
  catalogCourse("TMA970", "Inledande matematisk analys", {
    programme: "TKTFY",
    attemptsPerYear: 350,
    recentGrades: grades({ U: 53, "4": 47 }),
  }),
  catalogCourse("TDA357", "Databases", {
    swedishName: "Databaser",
    programme: "TKITE",
    attemptsPerYear: 380,
    surveyAnswers: { overall: [0, 5, 10, 30, 45], workload: [0, 0, 5, 30, 10] },
    periods: ["LP3", "LP4"],
    examiners: ["Ada Lovelace", "Åsa Lindqvist"],
  }),
  catalogCourse("TDA545", "Objektorienterad programvaruutveckling", { programme: "TKITE", ended: true }),
];
const codes = (query: Parameters<typeof queryCourses>[1]) => queryCourses(courses, query).active.map((c) => c.code);

describe("queryCourses", () => {
  it.each<[string, Parameters<typeof queryCourses>[1], string[]]>([
    ["words in any order ignoring diacritics", { q: "algebra linjar" }, ["TMV165"]],
    ["English name substring", { q: "databas" }, ["TDA357"]],
    ["Swedish name substring", { q: "databaser" }, ["TDA357"]],
    ["programme scope", { programme: "TKTFY" }, ["TMA970"]],
    ["semicolon-separated OR queries", { q: "databaser; tmv165" }, ["TMV165", "TDA357"]],
    ["trailing semicolon ignored", { q: "linjar ;" }, ["TMV165"]],
    ["examiner search", { q: "lovelace" }, ["TDA357"]],
    ["examiner search across diacritics", { q: "asa lindqvist", sort: "name", dir: "asc" }, ["TDA357", "TMV165"]],
    ["examiner scope", { examiner: "Ada Lovelace" }, ["TDA357"]],
    ["period filter single", { periods: ["LP4"] }, ["TDA357"]],
    ["period filter any match", { periods: ["LP1", "LP3"], sort: "name", dir: "asc" }, ["TDA357", "TMV165"]],
    ["period filter no match", { periods: ["LP2"] }, []],
  ])("%s", (_, query, expected) => {
    expect(codes(query)).toEqual(expected);
  });

  it("localizes to Swedish while matching English names, separates ended courses, and hoists exact codes", () => {
    const swedish = courses.map((c) => toCatalogCourse(c, "sv"));
    expect(queryCourses(swedish, { q: "databases" }).active[0]?.name).toBe("Databaser");
    const { active, ended } = queryCourses(courses, { q: "tkite" });
    expect([active.map((c) => c.code), ended.map((c) => c.code)]).toEqual([["TDA357"], ["TDA545"]]);
    expect(codes({ q: "tda357", sort: "attemptsPerYear", dir: "asc" })[0]).toBe("TDA357");
  });

  it("sorts with nulls last, breaks ties by size desc, sorts survey questions (workload asc), and filters large courses", () => {
    expect([codes({ sort: "passRate", dir: "asc" }), codes({ sort: "passRate", dir: "desc" })]).toEqual([
      ["TMA970", "TMV165", "TDA357"],
      ["TMV165", "TMA970", "TDA357"],
    ]);
    const rated = [
      ...courses,
      catalogCourse("TMA976", "Analys forts.", { surveyAnswers: { overall: [5, 8, 12, 10, 5], workload: [0, 10, 20, 5, 0] } }),
    ];
    expect(
      queryCourses(rated, { sort: "rating", dir: "desc" })
        .active.slice(0, 2)
        .map((c) => c.code),
    ).toEqual(["TDA357", "TMA976"]);
    expect(
      queryCourses(rated, { sort: "rating", dir: "asc" })
        .active.slice(0, 2)
        .map((c) => c.code),
    ).toEqual(["TMA976", "TDA357"]);
    expect(
      queryCourses(rated, { sort: "workload", dir: defaultSortDir("workload") })
        .active.slice(0, 2)
        .map((c) => c.code),
    ).toEqual(["TMA976", "TDA357"]);

    const passedAll = grades({ "5": 10 });
    const tied = [
      catalogCourse("AAA001", "Small", { recentGrades: passedAll, attemptsPerYear: 3 }),
      catalogCourse("AAA002", "Large", { recentGrades: passedAll, attemptsPerYear: 300 }),
      catalogCourse("AAA003", "Medium", { recentGrades: passedAll, attemptsPerYear: 30 }),
    ];
    expect(queryCourses(tied, { sort: "passRate", dir: "desc" }).active.map((c) => c.name)).toEqual(["Large", "Medium", "Small"]);
    expect(queryCourses(tied, { sort: "passRate", dir: "asc" }).active.map((c) => c.name)).toEqual(["Large", "Medium", "Small"]);

    const sizes = [49, 50, 51].map((attemptsPerYear) => catalogCourse(`AAA0${attemptsPerYear}`, "Course", { attemptsPerYear }));
    expect(queryCourses(sizes, { large: true }).active.map((c) => c.attemptsPerYear)).toEqual([51, 50]);
    expect(queryCourses(sizes, {}).active).toHaveLength(3);
  });
});

const UPCOMING: UpcomingMasters = {
  academicYear: "2027/2028",
  matrix: "https://example.com/matrix.xlsx",
  accreditations: {},
  masters: { MPAIN: { courseList: "https://example.com/mpain.pdf" }, MPDSC: { courseList: null } },
};
const newCourses: NewCourse[] = [
  { code: null, name: "Mathematics for AI", swedishName: "Mathematics for AI", periods: [], examiners: [], masters: ["MPDSC", "MPAIN"] },
  {
    code: "DAT700",
    name: "Advanced programming language theory",
    swedishName: "Avancerad programspråksteori",
    periods: ["LP4"],
    examiners: ["Ada Lovelace"],
    masters: [],
  },
];

describe("toCatalog, queryNewCourses & helpers", () => {
  const catalog = toCatalog(
    {
      generatedAt: "",
      evaluationsFetchedAt: "",
      plans: { academicYear: "", ruleNames: {}, starts: {}, upcomingMasters: UPCOMING },
      programmes: { TKITE: { name: "Software Engineering", swedishName: "Informationsteknik" } },
      courses,
      newCourses,
    },
    "en",
  );
  const foundNew = (q: Parameters<typeof queryNewCourses>[1]) => queryNewCourses(catalog.newCourses, q).map((c) => c.code ?? c.name);

  it("filters/sorts new courses, resolves course lists, and excludes them from programme scopes", () => {
    expect(foundNew({})).toEqual(["DAT700", "Mathematics for AI"]);
    expect(foundNew({ q: "dat700" })).toEqual(["DAT700"]);
    expect(foundNew({ q: "programsprak" })).toEqual(["DAT700"]);
    expect(foundNew({ q: "lovelace" })).toEqual(["DAT700"]);
    expect(foundNew({ q: "mpain" })).toEqual(["Mathematics for AI"]);
    expect(foundNew({ periods: ["LP4"] })).toEqual(["DAT700"]);
    expect(foundNew({ examiner: "Ada Lovelace" })).toEqual(["DAT700"]);
    expect(foundNew({ programme: "TKITE" })).toEqual([]);
    expect(catalog.newCourses.map((c) => c.courseList)).toEqual(["https://example.com/mpain.pdf", null]);
  });

  it("matches exact codes, counts/suggests examiners, and resolves periods and matched examiner", () => {
    expect(exactMatch(catalog, " tda357 ")).toEqual({ course: "TDA357" });
    expect(exactMatch(catalog, "TDA545")).toEqual({ course: "TDA545" });
    expect(exactMatch(catalog, "tkite")).toEqual({ programme: "TKITE" });
    expect(["TDA", "tda357; tmv165", "databases", "DAT700", ""].map((q) => exactMatch(catalog, q))).toEqual(Array(5).fill(undefined));
    expect(catalog.examiners).toEqual([
      { name: "Ada Lovelace", courses: 2 },
      { name: "Åsa Lindqvist", courses: 2 },
    ]);
    expect(matchExaminers(catalog.examiners, "lind asa").map((e) => e.name)).toEqual(["Åsa Lindqvist"]);
    expect(matchExaminers(catalog.examiners, "databaser; love").map((e) => e.name)).toEqual(["Ada Lovelace"]);
    expect(matchExaminers(catalog.examiners, "ad")).toEqual([]);
    expect(["TDA357", "DAT700", "NOPE"].map((code) => periodsThisYear(catalog, code))).toEqual([["LP3", "LP4"], ["LP4"], []]);
    const db = courses.find((c) => c.code === "TDA357")!;
    expect([examinerNamed(db, "lindqvist"), examinerNamed(db, "databases")]).toEqual(["Åsa Lindqvist", undefined]);
  });

  it("picks survey column, matches programmes by code/name/parts, and computes trend delta", () => {
    expect([
      surveyColumn("workload", "teaching"),
      surveyColumn("passRate", "teaching"),
      surveyColumn("rating", "teaching"),
      surveyColumn("passRate", undefined),
    ]).toEqual(["workload", "teaching", "overall", "overall"]);

    const programmes = {
      TKITE: { name: "Software Engineering", otherName: "Informationsteknik, civilingenjör" },
      TITEA: { name: "Informationsteknik", otherName: "Informationsteknik" },
      TKTFY: { name: "Engineering Physics", otherName: "Teknisk fysik" },
    };
    expect(matchProgrammes(programmes, "informationsteknik")).toEqual([
      { code: "TKITE", name: "Software Engineering" },
      { code: "TITEA", name: "Informationsteknik" },
    ]);
    expect(matchProgrammes(programmes, "physics").map((p) => p.code)).toEqual(["TKTFY"]);
    expect(matchProgrammes(programmes, "tkt; informationsteknik").map((p) => p.code)).toEqual(["TKITE", "TITEA", "TKTFY"]);
    expect(matchProgrammes(programmes, "t")).toEqual([]);

    const trend = [4.5, 3.5, 3.6, 3.7, 3.4].map((rating, i): TrendPoint => [2020 + i, rating]);
    expect(trendDelta(trend)).toBeCloseTo(-0.2);
    expect(trendDelta([[2025, 3.5]])).toBeNull();
  });
});
