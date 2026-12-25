import { describe, expect, it } from "vitest";
import { evalRound } from "../src/domain/test-fixtures.ts";
import { dedupe, type Round } from "./evaluations.ts";

const COUNTS = [1, 2, 3, 4, 5];
const round = (overrides: Partial<Round> = {}): Round => ({
  code: "TDA357",
  ...evalRound(2024, 40),
  periods: "LP2",
  respondents: 100,
  ...overrides,
});

describe("dedupe", () => {
  it("keeps the copy with more answered questions, then more answers, then first on tie", () => {
    const poor = round({ answers: 60 });
    const moreAnswers = round({ answers: 90, answerCounts: { overall: COUNTS } });
    const moreQuestions = round({ answers: 10, answerCounts: { overall: COUNTS, teaching: COUNTS } });
    expect(dedupe([poor, moreAnswers, moreQuestions])).toEqual([moreQuestions]);
    expect(dedupe([moreQuestions, moreAnswers, poor])).toEqual([moreQuestions]);
    expect(dedupe([round({ answers: 40 }), round({ answers: 50 })])).toEqual([round({ answers: 50 })]);
    const first = round({ minutes: "https://example.com/first" });
    expect(dedupe([first, round({ minutes: "https://example.com/second" })])).toEqual([first]);
  });

  it("keeps distinct code/year/periods rounds and sorts by code, year, and periods", () => {
    const rounds = [
      round({ code: "TDA357", academicYear: 2024, periods: "LP3" }),
      round({ code: "DAT151", academicYear: 2024, periods: "LP2" }),
      round({ code: "TDA357", academicYear: 2023, periods: "LP2" }),
      round({ code: "TDA357", academicYear: 2024, periods: "LP2" }),
      round({ code: "TDA357", academicYear: 2024, periods: null }),
    ];
    expect(dedupe(rounds).map(({ code, academicYear, periods }) => [code, academicYear, periods])).toEqual([
      ["DAT151", 2024, "LP2"],
      ["TDA357", 2023, "LP2"],
      ["TDA357", 2024, null],
      ["TDA357", 2024, "LP2"],
      ["TDA357", 2024, "LP3"],
    ]);
  });
});
