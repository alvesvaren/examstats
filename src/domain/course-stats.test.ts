import { describe, expect, it } from "vitest";
import { hasEnded, latestExam, partsOf, summarizeCourse, type Part } from "./course-stats.ts";
import { averageGradeOf, emptyCounts, passRateOf, type GradeCounts } from "./grades.ts";
import { grades } from "./test-fixtures.ts";

const sitting = (date: string, partial: Partial<GradeCounts>) => ({ date, grades: grades(partial) });
const TODAY = new Date("2026-09-27");
const course = {
  code: "TMA970",
  name: "Introductory mathematical analysis",
  swedishName: "Inledande matematisk analys",
  programme: "TKTFY",
};

const exam: Part = {
  type: "Tentamen",
  code: "0197",
  sittings: [
    sitting("2021-10-27", { U: 90, "3": 10 }),
    sitting("2023-10-25", { U: 50, "3": 30, "4": 20 }),
    sitting("2024-10-30", { U: 40, "3": 40, "5": 20 }),
    sitting("2025-10-29", { U: 30, "4": 50, "5": 20 }),
    sitting("2026-01-08", { U: 2, "3": 1 }),
    sitting("2026-09-01", { U: 1, "3": 9 }),
  ],
};

describe("partsOf", () => {
  it("merges renamed modules under their newest name, sums same-day sittings, and puts exams before larger labs", () => {
    const parts = partsOf([
      { type: "Laboration", code: "0297", date: "2025-10-01", grades: grades({ G: 500 }) },
      { type: "Tentamen", code: "0198", date: "2025-10-20", grades: grades({ "3": 10 }) },
      { type: "Tentamen", code: "0197", date: "2025-10-29", grades: grades({ "3": 100 }) },
      { type: "Förberedande kurs i matematik, del 1A", code: "0114", date: "2025-10-20", grades: grades({ G: 5 }) },
      { type: "Dugga, del A", code: "0114", date: "2026-01-05", grades: grades({ U: 1, G: 3 }) },
      { type: "Förberedande kurs i matematik, del 1A", code: "0114", date: "2025-10-20", grades: grades({ U: 2 }) },
    ]);
    expect(parts.map((p) => p.code)).toEqual(["0197", "0198", "0297", "0114"]);
    expect(parts[3]).toEqual({
      type: "Dugga, del A",
      code: "0114",
      sittings: [sitting("2025-10-20", { U: 2, G: 5 }), sitting("2026-01-05", { U: 1, G: 3 })],
    });
  });
});

describe("summarizeCourse", () => {
  it("uses the last three finished academic years (starting in September) for pass rate, grade and size", () => {
    const summary = summarizeCourse(course, [exam], TODAY);
    expect(summary.recentGrades).toEqual(grades({ U: 122, "3": 71, "4": 70, "5": 40 }));
    expect(passRateOf(summary.recentGrades)).toBeCloseTo(181 / 303);
    expect(averageGradeOf(summary.recentGrades)).toBeCloseTo((3 * 71 + 4 * 70 + 5 * 40) / 181);
    expect(summary.attemptsPerYear).toBe(101);
    // An August retake belongs to the year before, while September starts the new unfinished year.
    const augSep: Part = {
      type: "Tentamen",
      code: "0100",
      sittings: [sitting("2026-08-29", { "3": 10 }), sitting("2026-09-01", { U: 99 })],
    };
    expect(summarizeCourse(course, [augSep], TODAY).recentGrades).toEqual(grades({ "3": 10 }));
  });

  it("handles older results, U/G-only courses, and courses without results", () => {
    const old: Part = { type: "Tentamen", code: "0101", sittings: [sitting("2018-06-01", { U: 5, "3": 5 })] };
    expect(summarizeCourse(course, [old], TODAY)).toMatchObject({
      lastResult: "2018-06-01",
      recentGrades: grades({ U: 5, "3": 5 }),
      attemptsPerYear: 10,
    });
    const project: Part = { type: "Projekt", code: "0200", sittings: [sitting("2025-12-01", { U: 1, G: 9 })] };
    const ug = summarizeCourse(course, [project], TODAY);
    expect([passRateOf(ug.recentGrades), averageGradeOf(ug.recentGrades)]).toEqual([0.9, null]);
    expect(summarizeCourse(course, [], TODAY)).toEqual({ ...course, recentGrades: emptyCounts(), attemptsPerYear: 0, lastResult: null });
  });
});

describe("hasEnded", () => {
  it.each<[string | null, boolean, boolean, boolean]>([
    ["2025-03-28", false, false, false],
    ["2025-03-27", false, false, true],
    [null, false, false, true],
    ["2026-08-20", false, true, true],
    ["2023-01-10", true, false, false],
    [null, true, false, false],
    ["2026-03-19", true, true, false],
  ])("lastResult=%s planned=%s discontinued=%s -> %s", (lastResult, planned, discontinued, expected) => {
    expect(hasEnded(lastResult, { planned, discontinued }, TODAY)).toBe(expected);
  });
});

describe("latestExam", () => {
  it("skips tiny sittings and returns null without sittings", () => {
    expect(latestExam(exam.sittings)).toEqual({ date: "2025-10-29", passRate: 0.7, attempts: 100 });
    expect(latestExam([])).toBeNull();
  });
});
