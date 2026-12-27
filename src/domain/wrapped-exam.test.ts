import { describe, expect, it } from "vitest";
import {
  badDayPoints,
  bestResult,
  busyDayPoints,
  curvePoints,
  EVEN_SPLIT,
  examGrade,
  examStep,
  hallPoints,
  parseExamSession,
  pointsToNextGrade,
  setShare,
  splitCounts,
  splitPoints,
  type ExamState,
} from "./wrapped-exam.ts";
import type { WrappedDay } from "./wrapped.ts";

const day = (date: string, attempts: number, passes: number): WrappedDay => ({
  date,
  exams: 1,
  attempts,
  passes,
  largest: { code: "ABC123", name: "Course", swedishName: "Kurs" },
});

describe("grades", () => {
  it("fails below 12 points and gives a 5 from 24", () => {
    expect([0, 11, 12, 17, 18, 23, 24, 30].map(examGrade)).toEqual(["U", "U", "3", "3", "4", "4", "5", "5"]);
  });

  it("counts the points to the next grade", () => {
    expect(pointsToNextGrade(11)).toEqual({ grade: "3", points: 1 });
    expect(pointsToNextGrade(18)).toEqual({ grade: "5", points: 6 });
    expect(pointsToNextGrade(24)).toBeNull();
  });
});

describe("marking", () => {
  it("marks the exam hall by how many seats the guess is off", () => {
    expect(hallPoints(18, 18, 140)).toBe(6);
    // 28 of 140 seats is half of what gives nothing.
    expect(hallPoints(46, 18, 140)).toBe(3);
    expect(hallPoints(140, 18, 140)).toBe(0);
  });

  it("marks a day by its share of the busiest day", () => {
    const days = [day("2026-01-12", 3000, 2400), day("2026-02-03", 500, 400), day("2026-10-29", 2900, 2300)];
    expect(busyDayPoints("2026-01-12", days)).toBe(6);
    expect(busyDayPoints("2026-10-29", days)).toBe(5);
    expect(busyDayPoints("2026-02-03", days)).toBe(1);
    expect(busyDayPoints("2026-07-14", days)).toBe(0);
  });

  it("marks a day by how much worse than usual it went, and gives small days nothing", () => {
    // The usual fail rate is (500 + 400 + 100) / 4000 = 25%.
    const days = [day("2026-01-05", 1000, 500), day("2026-01-12", 2900, 2500), day("2026-04-02", 100, 0)];
    expect(badDayPoints("2026-01-05", days)).toBe(6);
    expect(badDayPoints("2026-01-12", days)).toBe(0);
    expect(badDayPoints("2026-04-02", days)).toBe(0);
    expect(badDayPoints("2026-07-14", days)).toBe(0);
  });

  it("marks a split by the results it puts in the wrong grade", () => {
    const answer = { U: 67, "3": 34, "4": 23, "5": 81 };
    expect(splitPoints(answer, answer)).toBe(6);
    // An even split puts 46 of 205 in the wrong grade.
    expect(splitPoints({ U: 52, "3": 51, "4": 51, "5": 51 }, answer)).toBe(3);
    expect(splitPoints({ U: 0, "3": 205, "4": 0, "5": 0 }, answer)).toBe(0);
  });

  it("marks a curve by its mean distance, without the point it starts from", () => {
    const answer = [0.75, 0.74, 0.76].map((passRate, i) => ({ at: String(2011 + i), passRate }));
    expect(curvePoints([0, 0.74, 0.76], answer)).toBe(6);
    expect(curvePoints([0.75, 0.74, 0.61], answer)).toBe(3);
    expect(curvePoints([0.75, 0.5, 0.5], answer)).toBe(0);
  });
});

describe("splitting results over the grades", () => {
  it("keeps the proportions of the other grades", () => {
    const split = setShare({ U: 0.2, "3": 0.4, "4": 0.2, "5": 0.2 }, "U", 0.6);
    expect(split.U).toBe(0.6);
    expect(split["3"]).toBeCloseTo(0.2);
    expect(split["4"]).toBeCloseTo(0.1);
    expect(split["5"]).toBeCloseTo(0.1);
  });

  it("shares evenly what a grade that had everything gives back", () => {
    const all = setShare(EVEN_SPLIT, "5", 1);
    expect(all).toEqual({ U: 0, "3": 0, "4": 0, "5": 1 });
    expect(setShare(all, "5", 0.4)).toEqual({ U: 0.6 / 3, "3": 0.6 / 3, "4": 0.6 / 3, "5": 0.4 });
  });

  it("rounds to whole results that add up to the total", () => {
    const counts = splitCounts(EVEN_SPLIT, 205);
    expect(counts).toEqual({ U: 52, "3": 51, "4": 51, "5": 51 });
  });
});

/** Hands in every question for the same points and goes on to the result. */
const answerAll = (start: ExamState, points: number, at: number) =>
  Array.from({ length: 5 }).reduce<ExamState>(
    (state) => examStep(examStep(state, { type: "handIn", points }), { type: "next", at }),
    start,
  );

describe("examStep", () => {
  it("goes from the cover through five marked questions to the result", () => {
    const first = examStep({ stage: "cover" }, { type: "start", at: 1000 });
    expect(first).toMatchObject({ stage: "question", paper: "regular", points: [], marked: false });
    const marked = examStep(first, { type: "handIn", points: 4 });
    expect(marked).toMatchObject({ points: [4], marked: true });
    // Nothing goes on before the answer is handed in, and an answer handed in stays handed in.
    expect(examStep(first, { type: "next", at: 2000 })).toBe(first);
    expect(examStep(marked, { type: "handIn", points: 6 })).toBe(marked);
    expect(answerAll(first, 3, 121_000)).toEqual({
      stage: "result",
      results: [{ paper: "regular", points: [3, 3, 3, 3, 3], seconds: 120 }],
    });
  });

  it("keeps the regular exam's result beside the re-exam's, and the better of them counts", () => {
    const regular = answerAll(examStep({ stage: "cover" }, { type: "start", at: 0 }), 4, 60_000);
    const both = answerAll(examStep(regular, { type: "start", at: 100_000 }), 2, 130_000);
    if (both.stage !== "result") throw new Error("The exam did not end");
    expect(both.results.map(({ paper, seconds }) => [paper, seconds])).toEqual([
      ["regular", 60],
      ["reExam", 30],
    ]);
    expect(bestResult(both.results).paper).toBe("regular");
  });

  it("counts the re-exam when it went better", () => {
    const [regular, reExam] = [
      { paper: "regular" as const, points: [1, 1, 1, 1, 1], seconds: 60 },
      { paper: "reExam" as const, points: [1, 1, 1, 1, 2], seconds: 60 },
    ];
    expect(bestResult([regular, reExam])).toBe(reExam);
  });
});

/** Adds to an answer that is a number. */
const add = (by: number) => ({ type: "answer" as const, update: (answer: unknown) => Number(answer ?? 0) + by });

describe("answers", () => {
  const first = examStep({ stage: "cover" }, { type: "start", at: 0 });

  it("changes from what they were, stay on the marked sheet and are gone on the next one", () => {
    const answered = examStep(examStep(first, add(10)), add(8));
    expect(answered).toMatchObject({ answer: 18, marked: false });
    const marked = examStep(answered, { type: "handIn", points: 6 });
    expect(marked).toMatchObject({ answer: 18, marked: true });
    expect(examStep(marked, add(1))).toBe(marked);
    expect(examStep(marked, { type: "next", at: 0 })).toMatchObject({ answer: null, marked: false });
  });
});

/** Stores an exam and reads it back. */
const read = (exam: unknown) => parseExamSession(JSON.stringify({ programme: "TKITE", exam }));

describe("parseExamSession", () => {
  const question = { stage: "question", paper: "regular", points: [4], marked: true, answer: 18, startedAt: 1000, earlier: null };
  const result = { paper: "regular", points: [1, 2, 3, 4, 5], seconds: 60 };

  it("reads back each stage of an exam", () => {
    for (const exam of [{ stage: "cover" }, question, { stage: "result", results: [result, { ...result, paper: "reExam" }] }])
      expect(read(exam)).toEqual({ programme: "TKITE", exam });
  });

  it("gives nothing for a missing, broken or impossible exam", () => {
    expect(parseExamSession(null)).toBeNull();
    expect(parseExamSession("{")).toBeNull();
    // Marked before any answer was handed in, still asking after the last question, and more points than there are.
    expect(read({ ...question, points: [] })).toBeNull();
    expect(read({ ...question, points: [1, 1, 1, 1, 1], marked: false })).toBeNull();
    expect(read({ ...question, points: [7] })).toBeNull();
    expect(read({ stage: "result", results: [] })).toBeNull();
    expect(read({ stage: "result", results: [{ ...result, points: [1] }] })).toBeNull();
  });
});
