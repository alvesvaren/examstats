import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  courseListSchema,
  courseSchema,
  programmeSchema,
  syllabusSchema,
  toChoices,
  toCourseNames,
  toCourses,
  toRequirements,
  toRounds,
} from "./programme-plans.ts";

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8"));
const programmesIn = (name: string) => programmeSchema.parse(fixture(name)).search.results;
const momentsOf = (programme: { yearClasses: { courseMoments: Parameters<typeof toCourses>[0] }[] }) =>
  programme.yearClasses.flatMap((y) => y.courseMoments);
const syllabusIn = (name: string) => syllabusSchema.parse(fixture(name)).search.results[0]!;

type ExpectedCourse = ReturnType<typeof toCourses>[number];
const course = (code: string, name: string, overrides: Partial<ExpectedCourse> = {}): ExpectedCourse => ({
  code,
  name,
  credits: 7.5,
  periods: ["LP2"],
  periodCredits: [7.5],
  rule: "V",
  track: null,
  block: null,
  choices: [],
  themes: [],
  ...overrides,
});

type ExpectedChoice = ReturnType<typeof toChoices>[number];
const choice = (
  id: number,
  kind: ExpectedChoice["kind"],
  text: string | null,
  overrides: Partial<ExpectedChoice> = {},
): ExpectedChoice => ({ id, kind, text, minCourses: null, minCredits: null, ...overrides });

describe("toCourses", () => {
  const [tkite] = programmesIn("chalmers-programme-plan.json");

  it("turns module rows into one course per active plan entry in period order, dropping cancelled entries (TDA507)", () => {
    expect(toCourses(momentsOf(tkite!))).toEqual([
      course("TDA548", "Fundamentals of program development", { periods: ["LP1"], rule: "O" }),
      course("LSP530", "Fiction for engineers", {
        periods: ["LP1", "LP2"],
        periodCredits: [3.5, 4],
        themes: [{ theme: "mts", credits: 7.5 }],
      }),
      course("MVE655", "Multivariable analysis", { choices: [5182] }),
      course("SJO955", "Introduction to law", { block: "A" }),
      course("TDA567", "Testing, debugging and verification", { block: "C", choices: [5156] }),
      course("DATX11", "Bachelor's thesis in Computer science and engineering", {
        credits: 15,
        periods: ["LP3", "LP4"],
        periodCredits: [7.5, 7.5],
        rule: "X",
      }),
      // The LP2 module row has 0 credits, so the course runs in LP3-LP4 only.
      course("MVE370", "Mathematics and society", {
        periods: ["LP3", "LP4"],
        periodCredits: [3, 4.5],
        themes: [{ theme: "mts", credits: 7.5 }],
      }),
      course("DAT216", "Design and implementation of graphical interfaces", {
        periods: ["LP4"],
        rule: "O",
        themes: [{ theme: "mts", credits: 3 }],
      }),
    ]);
  });

  it("keeps the choice ids of every module row once in a master's programme", () => {
    const [mpbio] = programmesIn("chalmers-master-plans.json");
    const bbt051 = toCourses(momentsOf(mpbio!)).filter((c) => c.code === "BBT051");
    expect(bbt051.map((c) => [c.choices, c.periodCredits])).toEqual([
      [[5102, 5215, 5218], [7.5]],
      [[5219], [7.5]],
    ]);
  });
});

describe("toChoices", () => {
  it("maps exclusive, recommended and compulsory-elective choices ordered by id", () => {
    const [tkite] = programmesIn("chalmers-programme-plan.json");
    expect(toChoices(momentsOf(tkite!))).toEqual([
      choice(5156, "exclusive", "Only one of the marked courses can be included in the degree"),
      choice(5182, "recommended", "Prerequisite for MPDSC and MPENM"),
    ]);

    const [mpbio, mpcas, mpbdp] = programmesIn("chalmers-master-plans.json");
    expect(toChoices(momentsOf(mpbio!))).toEqual([
      choice(5102, "pick", "The following courses are classified as compulsury elective and can be studied during both year 1 and 2.", {
        minCredits: 37.5,
      }),
      choice(
        5215,
        "recommended",
        "To acquire a profile from track Food and health, it is recommended to follow one or more of these specified courses",
      ),
      choice(
        5217,
        "recommended",
        "To acquire a profile from track Biomolecular science and technology, it is recommended to follow one or more of these specified courses",
      ),
      choice(
        5218,
        "recommended",
        "To acquire a profile from track Systems biotechnology and bioeconomy, it is recommended to follow one or more of these specified courses",
      ),
      choice(5219, "recommended", "These compulsory elective courses are recommended for year 2."),
    ]);
    expect(toChoices(momentsOf(mpcas!))).toEqual([
      choice(5103, "pick", null, { minCredits: 22.5 }),
      choice(5221, "recommended", "The course is normally followed during the second year of the Masters programme"),
    ]);
    expect(toChoices(momentsOf(mpbdp!))).toEqual([choice(5101, "pick", "At least one", { minCourses: 1 })]);
  });
});

describe("toRequirements", () => {
  const bachelor = syllabusIn("chalmers-syllabus-bachelor.json");

  it("reads themes and course lists, takes the largest theme demand, and deduplicates repeated lists", () => {
    expect(toRequirements(bachelor)).toEqual([
      { kind: "theme", theme: "environment", minCredits: 7.5 },
      { kind: "theme", theme: "mts", minCredits: 7.5 },
      { kind: "courses", courses: ["EDA322", "EEF031", "FFR105", "TDA507"], minCourses: 1 },
    ]);
    expect(toRequirements(syllabusIn("chalmers-syllabus-master.json"))).toEqual([]);
    expect(
      toRequirements({
        ...bachelor,
        degreeWithDegreeRequirements: [
          ...(bachelor.degreeWithDegreeRequirements ?? []),
          { reqCode: "CRED_MTS", reqCredit: 15 },
          { reqCode: "CRED_MTS", reqCredit: 0 },
        ],
        degreeWithDegreeSpecRequirements: [
          ...(bachelor.degreeWithDegreeSpecRequirements ?? []),
          ...(bachelor.degreeWithDegreeSpecRequirements ?? []).map((r) => ({ ...r, degreeSpecId: 999 })),
        ],
      }),
    ).toEqual([
      { kind: "theme", theme: "environment", minCredits: 7.5 },
      { kind: "theme", theme: "mts", minCredits: 15 },
      { kind: "courses", courses: ["EDA322", "EEF031", "FFR105", "TDA507"], minCourses: 1 },
    ]);
  });
});

describe("toRounds", () => {
  const [tda357, dat151] = courseSchema.parse(fixture("chalmers-courses.json")).search.results;

  it("reads seats, block, examiners and modules, skipping cancelled rounds and unknown courses", () => {
    const modules = [
      { code: "0206", credits: 3 },
      { code: "0106", credits: 4.5 },
    ];
    expect(toRounds(tda357)).toEqual([
      { periods: ["LP2"], block: "D+", examiners: ["Examiner1 Number1"], modules, seats: 185 },
      { periods: ["LP3"], block: "B+", examiners: ["Examiner2 Number1"], modules, seats: 165 },
    ]);
    expect(toRounds(dat151)).toEqual([
      {
        periods: ["LP2"],
        block: "B",
        examiners: ["Examiner1 Number1"],
        modules: [
          { code: "0212", credits: 1.5 },
          { code: "0112", credits: 6 },
        ],
        seats: null,
      },
    ]);
    const [first, second] = tda357!.courseRounds;
    expect(toRounds({ ...tda357!, courseRounds: [{ ...first!, cancelled: 1 }, second!] }).map((r) => r.seats)).toEqual([165]);
    expect(toRounds(undefined)).toEqual([]);
  });
});

describe("toCourseNames", () => {
  it("names each course from its newest syllabus and records the newest offered year", () => {
    const rows = courseListSchema.parse(fixture("chalmers-course-list.json")).results;
    expect(toCourseNames(rows)).toEqual([
      {
        code: "ACE550",
        en: "Community architecture and urban design",
        sv: "Arkitektur och stadsbyggnad för gemenskap",
        lastOffered: "2026/2027",
      },
      { code: "DAT405", en: "Introduction to data science and AI", sv: "Introduktion till data science och AI", lastOffered: "2022/2023" },
      { code: "MVE660", en: "Multivariable calculus", sv: "Flervariabelanalys", lastOffered: "2025/2026" },
      {
        code: "TRA340",
        en: "Design of sustainable infrastructure and urban transformation",
        sv: "Design av hållbar infrastruktur och stadsomvandling",
        lastOffered: null,
      },
    ]);
  });
});
