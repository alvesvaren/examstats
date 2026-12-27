import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { examinersFileSchema, type ExaminedCourseYear } from "../src/domain/examiners.ts";
import { readJson, writeJsonLines } from "./io.ts";
import {
  courseListSchema,
  courseSchema,
  programmeSchema,
  syllabusSchema,
  toChoices,
  toCourseNames,
  toCourses,
  toExaminedRounds,
  toRequirements,
  toRounds,
  updateExaminers,
} from "./programme-plans.ts";

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8"));

const programmesIn = (name: string) => programmeSchema.parse(fixture(name)).search.results;
const momentsOf = (programme: { yearClasses: { courseMoments: Parameters<typeof toCourses>[0] }[] }) =>
  programme.yearClasses.flatMap((y) => y.courseMoments);
const syllabusIn = (name: string) => syllabusSchema.parse(fixture(name)).search.results[0]!;

describe("toCourses", () => {
  const [tkite] = programmesIn("chalmers-programme-plan.json");

  it("turns the module rows of a plan into one course per plan entry, in period order", () => {
    expect(toCourses(momentsOf(tkite!))).toEqual([
      {
        code: "TDA548",
        name: "Fundamentals of program development",
        credits: 7.5,
        periods: ["LP1"],
        periodCredits: [7.5],
        rule: "O",
        track: null,
        block: null,
        choices: [],
        themes: [],
      },
      {
        code: "LSP530",
        name: "Fiction for engineers",
        credits: 7.5,
        periods: ["LP1", "LP2"],
        periodCredits: [3.5, 4],
        rule: "V",
        track: null,
        block: null,
        choices: [],
        themes: [{ theme: "mts", credits: 7.5 }],
      },
      {
        code: "MVE655",
        name: "Multivariable analysis",
        credits: 7.5,
        periods: ["LP2"],
        periodCredits: [7.5],
        rule: "V",
        track: null,
        block: null,
        choices: [5182],
        themes: [],
      },
      {
        code: "SJO955",
        name: "Introduction to law",
        credits: 7.5,
        periods: ["LP2"],
        periodCredits: [7.5],
        rule: "V",
        track: null,
        block: "A",
        choices: [],
        themes: [],
      },
      {
        code: "TDA567",
        name: "Testing, debugging and verification",
        credits: 7.5,
        periods: ["LP2"],
        periodCredits: [7.5],
        rule: "V",
        track: null,
        block: "C",
        choices: [5156],
        themes: [],
      },
      {
        code: "DATX11",
        name: "Bachelor's thesis in Computer science and engineering",
        credits: 15,
        periods: ["LP3", "LP4"],
        periodCredits: [7.5, 7.5],
        rule: "X",
        track: null,
        block: null,
        choices: [],
        themes: [],
      },
      {
        // The LP2 module row has no credits, so the course does not run in LP2.
        code: "MVE370",
        name: "Mathematics and society",
        credits: 7.5,
        periods: ["LP3", "LP4"],
        periodCredits: [3, 4.5],
        rule: "V",
        track: null,
        block: null,
        choices: [],
        themes: [{ theme: "mts", credits: 7.5 }],
      },
      {
        code: "DAT216",
        name: "Design and implementation of graphical interfaces",
        credits: 7.5,
        periods: ["LP4"],
        periodCredits: [7.5],
        rule: "O",
        track: null,
        block: null,
        choices: [],
        themes: [{ theme: "mts", credits: 3 }],
      },
    ]);
  });

  it("drops a cancelled plan entry", () => {
    const codes = toCourses(momentsOf(tkite!)).map((c) => c.code);
    expect(codes).not.toContain("TDA507");
  });
});

describe("toChoices", () => {
  it("maps exclusive and recommended choices of a bachelor's programme, ordered by id", () => {
    const [tkite] = programmesIn("chalmers-programme-plan.json");
    expect(toChoices(momentsOf(tkite!))).toEqual([
      {
        id: 5156,
        kind: "exclusive",
        text: "Only one of the marked courses can be included in the degree",
        minCourses: null,
        minCredits: null,
      },
      { id: 5182, kind: "recommended", text: "Prerequisite for MPDSC and MPENM", minCourses: null, minCredits: null },
    ]);
  });

  it("maps the compulsory electives of master's programmes, in credits, in courses and without a text", () => {
    const [mpbio, mpcas, mpbdp] = programmesIn("chalmers-master-plans.json");
    expect(toChoices(momentsOf(mpbio!))).toEqual([
      {
        id: 5102,
        kind: "pick",
        text: "The following courses are classified as compulsury elective and can be studied during both year 1 and 2.",
        minCourses: null,
        minCredits: 37.5,
      },
      {
        id: 5215,
        kind: "recommended",
        text: "To acquire a profile from track Food and health, it is recommended to follow one or more of these specified courses",
        minCourses: null,
        minCredits: null,
      },
      {
        id: 5217,
        kind: "recommended",
        text: "To acquire a profile from track Biomolecular science and technology, it is recommended to follow one or more of these specified courses",
        minCourses: null,
        minCredits: null,
      },
      {
        id: 5218,
        kind: "recommended",
        text: "To acquire a profile from track Systems biotechnology and bioeconomy, it is recommended to follow one or more of these specified courses",
        minCourses: null,
        minCredits: null,
      },
      {
        id: 5219,
        kind: "recommended",
        text: "These compulsory elective courses are recommended for year 2.",
        minCourses: null,
        minCredits: null,
      },
    ]);
    expect(toChoices(momentsOf(mpcas!))).toEqual([
      { id: 5103, kind: "pick", text: null, minCourses: null, minCredits: 22.5 },
      {
        id: 5221,
        kind: "recommended",
        text: "The course is normally followed during the second year of the Masters programme",
        minCourses: null,
        minCredits: null,
      },
    ]);
    expect(toChoices(momentsOf(mpbdp!))).toEqual([{ id: 5101, kind: "pick", text: "At least one", minCourses: 1, minCredits: null }]);
  });
});

describe("toCourses with tracks and choices of a master's programme", () => {
  it("keeps the choice ids of every module row once", () => {
    const [mpbio] = programmesIn("chalmers-master-plans.json");
    const bbt051 = toCourses(momentsOf(mpbio!)).filter((c) => c.code === "BBT051");
    expect(bbt051.map((c) => [c.choices, c.periodCredits])).toEqual([
      [[5102, 5215, 5218], [7.5]],
      [[5219], [7.5]],
    ]);
  });
});

describe("toRequirements", () => {
  const bachelor = syllabusIn("chalmers-syllabus-bachelor.json");

  it("reads a theme in credits and a list of courses, and ignores the other requirements", () => {
    expect(toRequirements(bachelor)).toEqual([
      { kind: "theme", theme: "environment", minCredits: 7.5 },
      { kind: "theme", theme: "mts", minCredits: 7.5 },
      { kind: "courses", courses: ["EDA322", "EEF031", "FFR105", "TDA507"], minCourses: 1 },
    ]);
  });

  it("has no requirements when the syllabus asks for no theme or list", () => {
    expect(toRequirements(syllabusIn("chalmers-syllabus-master.json"))).toEqual([]);
  });

  it("keeps the largest demand of a theme across degrees and shows a repeated list once", () => {
    const requirements = toRequirements({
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
    });
    expect(requirements).toEqual([
      { kind: "theme", theme: "environment", minCredits: 7.5 },
      { kind: "theme", theme: "mts", minCredits: 15 },
      { kind: "courses", courses: ["EDA322", "EEF031", "FFR105", "TDA507"], minCourses: 1 },
    ]);
  });
});

describe("toRounds", () => {
  const [tda357, dat151] = courseSchema.parse(fixture("chalmers-courses.json")).search.results;

  it("reads the seats, block, examiners and modules of each round of a seat-limited course", () => {
    expect(toRounds(tda357)).toEqual([
      {
        periods: ["LP2"],
        block: "D+",
        examiners: ["Examiner1 Number1"],
        modules: [
          { code: "0206", credits: 3 },
          { code: "0106", credits: 4.5 },
        ],
        seats: 185,
      },
      {
        periods: ["LP3"],
        block: "B+",
        examiners: ["Examiner2 Number1"],
        modules: [
          { code: "0206", credits: 3 },
          { code: "0106", credits: 4.5 },
        ],
        seats: 165,
      },
    ]);
  });

  it("has no seats when the round takes everyone who qualifies", () => {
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
  });

  it("skips a cancelled round and has no rounds for an unknown course", () => {
    const [first, second] = tda357!.courseRounds;
    expect(toRounds({ ...tda357!, courseRounds: [{ ...first!, cancelled: 1 }, second!] }).map((r) => r.seats)).toEqual([165]);
    expect(toRounds(undefined)).toEqual([]);
  });
});

const change = (decisionDate: string, oldValue: string, newValue: string) => ({
  code: "EXAMINATOR",
  decisionDate,
  oldValue: oldValue.split(", ").filter(Boolean),
  newValue: newValue.split(", "),
  presInfo: "[Course round 1]",
});

describe("toExaminedRounds", () => {
  const [tma227] = courseSchema.parse(fixture("chalmers-examiners.json")).search.results;
  const examinersAfter = (...changes: ReturnType<typeof change>[]) => toExaminedRounds({ ...tma227!, changes })[0]!.examiners;

  it("reads the exam days and the examiners of each round that ran, without their ids", () => {
    expect(toExaminedRounds(tma227)).toEqual([
      {
        periods: ["LP4"],
        exams: ["2022-10-07", "2023-06-02", "2023-08-23"],
        examiners: [
          { names: ["Examiner1 Number1"] },
          { from: "2022-11-14", names: ["Examiner2 Number1"] },
          { from: "2023-04-06", names: ["Examiner3 Number1"] },
        ],
      },
    ]);
  });

  it("orders the changes of a day by who each hands over to", () => {
    expect(
      examinersAfter(
        change("2023-03-09", "Ada", "Grace"),
        change("2023-05-16", "Ada", "Examiner3 Number1"),
        change("2023-03-09", "Grace", "Ada"),
      ),
    ).toEqual([{ names: ["Ada"] }, { from: "2023-05-16", names: ["Examiner3 Number1"] }]);
  });

  it("trusts the round's examiner when the log ends with someone else", () => {
    expect(examinersAfter(change("2023-03-09", "Ada", "Grace"))).toEqual([{ names: ["Examiner3 Number1"] }]);
  });

  it("counts a round's first examiner from the start", () => {
    expect(examinersAfter(change("2023-03-09", "", "Examiner3 Number1"))).toEqual([{ names: ["Examiner3 Number1"] }]);
  });

  it("ignores the changes of another round", () => {
    const other = { ...change("2023-03-09", "Ada", "Examiner3 Number1"), presInfo: "[Course round 2]" };
    expect(examinersAfter(other)).toEqual([{ names: ["Examiner3 Number1"] }]);
  });

  it("reads several examiners from a change, in whatever order they come", () => {
    const { courseRounds } = tma227!;
    const [first, second] = ["Åke", "Grace"].map((fName) => ({ fName, lName: "Number1" }));
    const examinersWith = (examiners: (typeof courseRounds)[number]["examiners"]) =>
      toExaminedRounds({
        ...tma227!,
        changes: [change("2023-03-09", "Ada Number1, Åke Number1", "Åke Number1, Grace Number1")],
        courseRounds: courseRounds.map((r) => ({ ...r, examiners })),
      })[0]!.examiners;
    const expected = [{ names: ["Ada Number1", "Åke Number1"] }, { from: "2023-03-09", names: ["Grace Number1", "Åke Number1"] }];
    expect(examinersWith([first!, second!])).toEqual(expected);
    expect(examinersWith([second!, first!])).toEqual(expected);
  });

  it.each(["7 Xyz 2022 am J", "31 Nov 2022 am J"])("leaves out the exam day %s and reports it", (exam) => {
    const courseRounds = tma227!.courseRounds.map((r) => ({
      ...r,
      moments: r.moments.map((m) => ({ ...m, examOccasions: [{ exam, cancelled: 0 }, ...m.examOccasions] })),
    }));
    const unreadable: string[] = [];
    expect(toExaminedRounds({ ...tma227!, courseRounds }, (day) => unreadable.push(day))).toEqual(toExaminedRounds(tma227));
    expect(unreadable).toEqual([exam]);
  });
});

const courseQuerySchema = z.object({
  filter: z.object({ acYear: z.object({ _eq: z.string() }), courseCode: z.object({ _eq: z.string() }) }),
});
const row = (courseCode: string, start: number) => ({ courseCode, acYear: `${start}/${start + 1}` });
const examinedBy = (code: string, academicYear: number, name: string): ExaminedCourseYear => ({
  code,
  academicYear,
  rounds: [{ periods: ["LP4"], exams: [], examiners: [{ names: [name] }] }],
});

describe("updateExaminers", () => {
  const [tma227] = courseSchema.parse(fixture("chalmers-examiners.json")).search.results;
  const answer: unknown = fixture("chalmers-examiners.json");
  const rounds = toExaminedRounds(tma227);
  const dir = mkdtempSync(path.join(tmpdir(), "examiners-"));
  const env = {
    API_URL: "https://api.example.com",
    CONCURRENCY: 2,
    EXAMINERS_FILE: path.join(dir, "examiners.json"),
    ACADEMIC_YEAR: "2024/2025",
  };
  const AUGUST = new Date("2024-08-20T12:00:00Z");
  const OCTOBER = new Date("2024-10-20T12:00:00Z");
  const store = (...courseYears: ExaminedCourseYear[]) => writeJsonLines(env.EXAMINERS_FILE, {}, "courseYears", courseYears);
  const stored = async () => (await readJson(env.EXAMINERS_FILE, examinersFileSchema)).courseYears;

  /** Answers every request with the fixture's course, and returns the list of course years asked for. */
  function stubApi() {
    const requested: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      const query: unknown = JSON.parse(new URL(url).searchParams.get("variables") ?? "");
      const {
        acYear: { _eq: year },
        courseCode: { _eq: courseCode },
      } = courseQuerySchema.parse(query).filter;
      requested.push(`${courseCode} ${year}`);
      return Promise.resolve(new Response(JSON.stringify(answer).replace('"TMA227"', JSON.stringify(courseCode))));
    });
    return requested;
  }

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    rmSync(env.EXAMINERS_FILE, { force: true });
  });
  afterAll(() => rmSync(dir, { recursive: true }));

  it("fetches the previous year until its re-exams are over and what the file lacks, and keeps the earlier years it has", async () => {
    const kept = examinedBy("TMA227", 2022, "Ada");
    await store(kept, examinedBy("TMA227", 2023, "Outdated"));
    const requested = stubApi();
    const listed = [row("TMA227", 2022), row("ABC123", 2022), row("TMA227", 2023), row("TMA227", 2024)];
    await updateExaminers(env, listed, new Map([["TMA227", tma227]]), AUGUST);

    expect(requested).toEqual(["TMA227 2023/2024", "ABC123 2022/2023"]);
    const expected = [
      { code: "ABC123", academicYear: 2022, rounds },
      kept,
      { code: "TMA227", academicYear: 2023, rounds },
      { code: "TMA227", academicYear: 2024, rounds },
    ];
    expect(await stored()).toEqual(expected);

    await updateExaminers(env, listed, new Map([["TMA227", tma227]]), OCTOBER);
    expect(requested).toHaveLength(2);
    expect(await stored()).toEqual(expected);
  });

  it("keeps the examiners it has when the API answers without them", async () => {
    const codes = ["AAA111", "BBB222", "CCC333", "DDD444", "EEE555"];
    const before = codes.map((code) => examinedBy(code, 2024, "Ada"));
    await store(...before);
    const withoutExaminers = { ...tma227!, courseRounds: tma227!.courseRounds.map((r) => ({ ...r, examiners: [] })) };
    const answers = new Map([
      ["AAA111", undefined],
      ["BBB222", withoutExaminers],
      ...codes.slice(2).map((code) => [code, tma227] as const),
    ]);
    await updateExaminers(
      env,
      codes.map((code) => row(code, 2024)),
      answers,
      OCTOBER,
    );
    expect(await stored()).toEqual([...before.slice(0, 2), ...codes.slice(2).map((code) => ({ code, academicYear: 2024, rounds }))]);
  });

  it("fails and leaves the file as it was when many courses lose their rounds", async () => {
    const codes = ["AAA111", "BBB222", "CCC333", "DDD444"];
    const before = codes.map((code) => examinedBy(code, 2024, "Ada"));
    await store(...before);
    const answers = new Map([["AAA111", undefined], ...codes.slice(1).map((code) => [code, tma227] as const)]);
    await expect(
      updateExaminers(
        env,
        codes.map((code) => row(code, 2024)),
        answers,
        OCTOBER,
      ),
    ).rejects.toThrow("Only 3 of 4 courses");
    expect(await stored()).toEqual(before);
  });

  it("fails when it can read few of the exam days", async () => {
    const courseRounds = tma227!.courseRounds.map((r) => ({
      ...r,
      moments: r.moments.map((m) => ({
        ...m,
        examOccasions: m.examOccasions.map((o) => ({ ...o, exam: o.exam.replace(/\p{L}{3}/u, "Xyz") })),
      })),
    }));
    const update = updateExaminers(env, [row("TMA227", 2024)], new Map([["TMA227", { ...tma227!, courseRounds }]]), OCTOBER);
    await expect(update).rejects.toThrow("Could not read 3 exam days");
  });
});

describe("toCourseNames", () => {
  const rows = courseListSchema.parse(fixture("chalmers-course-list.json")).results;

  it("names each course as its newest syllabus does, and gives the newest academic year chalmers.se offers it in", () => {
    expect(toCourseNames(rows)).toEqual([
      // Renamed in 2024/2025.
      {
        code: "ACE550",
        en: "Community architecture and urban design",
        sv: "Arkitektur och stadsbyggnad för gemenskap",
        lastOffered: "2026/2027",
      },
      { code: "DAT405", en: "Introduction to data science and AI", sv: "Introduktion till data science och AI", lastOffered: "2022/2023" },
      // The syllabus of 2026/2027 discontinues the course.
      { code: "MVE660", en: "Multivariable calculus", sv: "Flervariabelanalys", lastOffered: "2025/2026" },
      // Its only syllabus discontinues it.
      {
        code: "TRA340",
        en: "Design of sustainable infrastructure and urban transformation",
        sv: "Design av hållbar infrastruktur och stadsomvandling",
        lastOffered: null,
      },
    ]);
  });
});
