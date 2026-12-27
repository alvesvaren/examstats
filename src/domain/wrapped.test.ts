import { beforeEach, describe, expect, it } from "vitest";
import type { Part } from "./course-stats.ts";
import type { GradeCounts } from "./grades.ts";
import { datedPlan, grades, planCourse } from "./test-fixtures.ts";
import { dipsOf, wrappedOf, wrappedSchema, type WrappedInputs } from "./wrapped.ts";

type Sittings = Record<string, Partial<GradeCounts>>;

const part = (sittings: Sittings, type = "Tentamen"): Part => ({
  type,
  code: "0101",
  sittings: Object.entries(sittings).map(([date, counts]) => ({ date, grades: grades(counts) })),
});

const course = (code: string, sittings: Sittings) => ({ code, name: `${code} sv`, programme: null, parts: [part(sittings)] });

const inputs = (): WrappedInputs => ({
  results: {
    programmes: {},
    courses: [
      // 90% failed.
      course("TOUGH1", { "2026-10-29": { U: 90, "3": 10 }, "2025-10-29": { "5": 100 } }),
      // Everyone passed, most with a 5.
      course("KIND01", { "2026-01-15": { "3": 10, "4": 10, "5": 180 } }),
      // As many fails as fives, and little between them.
      course("SPLIT1", { "2026-01-12": { U: 100, "3": 10, "4": 10, "5": 120 } }),
      course("NO3S01", { "2026-01-12": { U: 5, "3": 1, "4": 60, "5": 74 } }),
      // Half failed on a large day of its own.
      course("WORST1", { "2026-08-17": { U: 160, "3": 100, "4": 40, "5": 10 } }),
      // All failed, but on a day with few results.
      course("ALONE1", { "2026-08-20": { U: 1 }, "2026-08-21": { "4": 1 } }),
      // Pass or fail only, so there are no grades to ask about.
      course("PASSG1", { "2026-03-16": { U: 100, G: 1 } }),
      course("DUEL01", { "2026-05-30": { U: 10, "3": 90 } }),
      course("DUEL02", { "2026-05-30": { U: 50, "3": 50 } }),
      { ...course("LAB001", {}), parts: [part({ "2026-02-02": { U: 5000 } }, "Laboration")] },
    ],
  },
  plans: {
    programmes: [
      datedPlan("TKONE", "2025/2026", {
        1: ["DUEL01", "DUEL02", "KIND01"].map((code) => planCourse(code, { rule: "O" })),
        2: [planCourse("TOUGH1", { rule: "O" }), planCourse("NO3S01", { rule: "V" })],
      }),
      datedPlan("TKFEW", "2026/2027", { 1: [planCourse("DUEL01", { rule: "O" }), planCourse("DUEL02", { rule: "O" })] }),
      datedPlan("TKOLD", "2021/2022", { 1: ["DUEL01", "DUEL02", "KIND01", "TOUGH1"].map((code) => planCourse(code, { rule: "O" })) }),
    ],
  },
  names: {
    programmes: { TKONE: { en: "One", sv: "Ett" } },
    courses: [{ code: "TOUGH1", en: "Tough", sv: "Svår", lastOffered: null }],
  },
  papersByCourse: new Map([["TOUGH1", [{ date: "2026-10-29", kind: "exam" }]]]),
});

/** A programme whose only plan has the courses in its first year. */
const programmeOf = (code: string, courses: string[]) =>
  datedPlan(code, "2025/2026", { 1: courses.map((c) => planCourse(c, { rule: "O" })) });

describe("wrappedOf", () => {
  let input: WrappedInputs;
  beforeEach(() => {
    input = inputs();
  });

  const wrapped = () => {
    const result = wrappedOf(input, 2026);
    if (!result) throw new Error("No wrapped year");
    return wrappedSchema.parse(result);
  };

  it("counts the exams of the year and leaves out labs and other years", () => {
    const { exams, through, grades: all, days } = wrapped();
    expect({ exams, through }).toEqual({ exams: 10, through: "2026-10-29" });
    expect(all).toEqual(grades({ U: 516, "3": 271, "4": 121, "5": 384, G: 1 }));
    expect(days.find(({ date }) => date === "2026-01-12")).toMatchObject({
      exams: 2,
      attempts: 380,
      passes: 275,
      largest: { code: "SPLIT1" },
    });
  });

  it("picks each question's exam, and never one that only grades pass or fail", () => {
    const { regular, reExam } = wrapped();
    expect(regular.toughest).toEqual({
      course: { code: "TOUGH1", name: "Tough", swedishName: "Svår" },
      date: "2026-10-29",
      grades: grades({ U: 90, "3": 10 }),
      hasPaper: true,
    });
    expect(regular.split.course.code).toBe("SPLIT1");
    expect(reExam.kindest.course.code).toBe("KIND01");
    expect(reExam.withoutThrees.course.code).toBe("NO3S01");
  });

  it("picks the days, where the worst one needs many results", () => {
    const { regular, reExam } = wrapped();
    expect(regular.busiestDay).toBe("2026-01-12");
    expect(reExam.worstDay).toBe("2026-08-17");
  });

  it("takes the day with the most results as the busiest, not the one with the most exams", () => {
    input.results.courses.push(course("TINY01", { "2026-05-30": { "3": 1 } }));
    const { days, regular } = wrapped();
    expect(days.find(({ date }) => date === "2026-05-30")).toMatchObject({ exams: 3, attempts: 201 });
    expect(regular.busiestDay).toBe("2026-01-12");
  });

  it("counts exams with many results and exams with one", () => {
    expect(wrapped().regular.sizes).toEqual({ large: 8, single: 2, singlePassed: 1 });
    expect(wrapped().reExam.august).toEqual({ exams: 3, attempts: 312, passes: 151 });
  });

  it("draws one curve over the years and one over the months with enough results", () => {
    const { regular, reExam } = wrapped();
    expect(regular.curve.map(({ at }) => at)).toEqual(["2025", "2026"]);
    expect(regular.curve[0]?.passRate).toBe(1);
    expect(reExam.curve.map(({ at }) => at)).toEqual(["2026-01", "2026-03", "2026-05", "2026-08", "2026-10"]);
  });

  it("starts the curve over the years at 2011, the first year with every month", () => {
    input.results.courses.push(course("OLD001", { "2010-10-20": { U: 200 }, "2011-10-20": { "3": 200 } }));
    expect(wrapped().regular.curve.map(({ at }) => at)).toEqual(["2011", "2025", "2026"]);
  });

  it.each(["quiz", "mock-exam", "mock-quiz"] as const)("does not take a %s of the same day for the exam", (kind) => {
    input.papersByCourse = new Map([["TOUGH1", [{ date: "2026-10-29", kind }]]]);
    expect(wrapped().regular.toughest).toMatchObject({ course: { code: "TOUGH1" }, hasPaper: false });
  });

  it("pairs a course with the next largest one, but skips those with nearly the same fail rate", () => {
    input.results.courses.push(
      course("RATE20", { "2026-03-20": { U: 80, "3": 320 } }),
      course("RATE25", { "2026-03-20": { U: 75, "3": 225 } }),
      course("RATE40", { "2026-03-20": { U: 80, "3": 120 } }),
      course("RATE60", { "2026-03-20": { U: 60, "3": 40 } }),
    );
    input.plans.programmes = [programmeOf("TKONE", ["RATE20", "RATE25", "RATE40", "RATE60"])];
    expect(wrapped().programmes[0]!.duels.regular.map((pair) => pair.map(({ code }) => code))).toEqual([
      ["RATE20", "RATE40"],
      ["RATE25", "RATE60"],
    ]);
  });

  it("leaves out programmes that only get two duels with a small course or one from a track", () => {
    const three = ["DUEL01", "DUEL02", "KIND01"];
    input.results.courses.push(course("SMALL1", { "2026-05-30": { U: 49 } }));
    const compulsory = three.map((code) => planCourse(code, { rule: "O" }));
    input.plans.programmes = [
      programmeOf("TKALL", [...three, "TOUGH1"]),
      programmeOf("TKSMA", [...three, "SMALL1"]),
      datedPlan("TKTRA", "2025/2026", { 1: [...compulsory, planCourse("TOUGH1", { rule: "O", track: "TRACK" })] }),
    ];
    expect(wrapped().programmes.map(({ code }) => code)).toEqual(["TKALL"]);
  });

  it("reads the plans of both academic years that the year is in", () => {
    input.plans.programmes = [
      programmeOf("TKONE", ["DUEL01", "DUEL02"]),
      datedPlan("TKONE", "2026/2027", { 1: ["KIND01", "TOUGH1"].map((code) => planCourse(code, { rule: "O" })) }),
    ];
    expect(wrapped().programmes.map(({ code }) => code)).toEqual(["TKONE"]);
  });

  it("pairs a programme's compulsory courses, and no course twice", () => {
    const { programmes } = wrapped();
    // TKFEW has too few courses for a paper, and TKOLD has no plan in the year.
    expect(programmes.map(({ code, name, swedishName }) => ({ code, name, swedishName }))).toEqual([
      { code: "TKONE", name: "One", swedishName: "Ett" },
    ]);
    const codes = programmes[0]!.duels.regular.map((pair) => pair.map(({ code }) => code));
    // KIND01 has no fails and DUEL01 10%, so each meets one of the others.
    expect(codes).toEqual([
      ["DUEL01", "KIND01"],
      ["DUEL02", "TOUGH1"],
    ]);
  });

  it("fills a short programme's re-exam from all of Chalmers, and says so", () => {
    const { duels, reExamIsOwn } = wrapped().programmes[0]!;
    const own = duels.regular.flat().map(({ code }) => code);
    const others = duels.reExam.flat().map(({ code }) => code);
    expect(reExamIsOwn).toBe(false);
    expect(others).toHaveLength(4);
    expect(others.filter((code) => own.includes(code))).toEqual([]);
  });

  it("asks about the programme's own courses in both papers when it has enough of them", () => {
    const all = ["DUEL01", "DUEL02", "KIND01", "TOUGH1", "SPLIT1", "NO3S01", "WORST1", "PASSG1"];
    input.plans.programmes = [datedPlan("TKONE", "2025/2026", { 1: all.map((code) => planCourse(code, { rule: "O" })) })];
    expect(wrapped().programmes.map(({ code, reExamIsOwn }) => ({ code, reExamIsOwn }))).toEqual([{ code: "TKONE", reExamIsOwn: true }]);
  });

  it("is null when the year has too few results for every question", () => {
    expect(wrappedOf(input, 2024)).toBeNull();
    input.results.courses = input.results.courses.slice(0, 2);
    expect(wrappedOf(input, 2026)).toBeNull();
  });
});

/** A curve of 2026 from its rates by month. */
const curve = (rates: Record<string, number>) => Object.entries(rates).map(([month, passRate]) => ({ at: `2026-${month}`, passRate }));

describe("dipsOf", () => {
  it("finds the two lowest months in order, and knows when both have re-exams", () => {
    const { dips, areReExams } = dipsOf(curve({ "01": 0.76, "04": 0.62, "05": 0.84, "08": 0.55 }));
    expect(dips.map(({ at }) => at)).toEqual(["2026-04", "2026-08"]);
    expect(areReExams).toBe(true);
  });

  it("does not take another low month for one with re-exams", () => {
    // As in 2024, when June was lower than April.
    expect(dipsOf(curve({ "04": 0.636, "06": 0.633, "08": 0.516 }))).toMatchObject({
      dips: [{ at: "2026-06" }, { at: "2026-08" }],
      areReExams: false,
    });
  });
});
