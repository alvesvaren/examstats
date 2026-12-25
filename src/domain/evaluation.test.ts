import { describe, expect, it } from "vitest";
import {
  missingQuestions,
  pooledAnswerCounts,
  questionMean,
  QUESTIONS,
  ratedRounds,
  ratingTrend,
  summarizeEvaluations,
  surveyAnswersOf,
} from "./evaluation.ts";
import { evalRound } from "./test-fixtures.ts";

describe("summarizeEvaluations", () => {
  it("pools overall answers, ignores rounds without answer counts, and needs at least five answers", () => {
    const pooled = [
      evalRound(2023, 4, { overall: 2 }, { overall: [1, 2, 1, 0, 0] }),
      evalRound(2024, 4, { overall: 4.5 }, { overall: [0, 0, 0, 2, 2] }),
    ];
    expect(summarizeEvaluations(pooled)).toEqual({
      mean: 3.25,
      median: 3.5,
      sd: Math.sqrt(1.9375),
      answers: 8,
      rounds: 2,
      overallAnswers: [1, 2, 1, 2, 2],
    });
    expect(
      summarizeEvaluations([evalRound(2023, 50, { overall: 1 }), evalRound(2024, 6, { overall: 4 }, { overall: [0, 0, 0, 6, 0] })]),
    ).toEqual({ mean: 4, median: 4, sd: 0, answers: 6, rounds: 1, overallAnswers: [0, 0, 0, 6, 0] });
    expect(
      summarizeEvaluations([evalRound(2024, 2, {}, { overall: [0, 0, 0, 0, 2] }), evalRound(2025, 2, {}, { overall: [0, 0, 0, 0, 2] })]),
    ).toBeNull();
    expect(summarizeEvaluations([])).toBeNull();
  });
});

describe("surveyAnswersOf & pooledAnswerCounts", () => {
  it("pools each question over rounds and drops questions with fewer than five answers", () => {
    const rounds = [
      evalRound(2023, 3, {}, { overall: [0, 0, 1, 1, 1], workload: [0, 0, 1, 1, 1] }),
      evalRound(2024, 2, {}, { overall: [0, 0, 0, 2, 0], workload: [0, 0, 2, 0, 0], teaching: [0, 0, 0, 2, 0] }),
      evalRound(2025, 40),
    ];
    expect(surveyAnswersOf(rounds)).toEqual({ overall: [0, 0, 1, 3, 1], workload: [0, 0, 3, 1, 1] });
    expect(pooledAnswerCounts(rounds, "workload")).toEqual([0, 0, 3, 1, 1]);
    expect(pooledAnswerCounts(rounds, "assessment")).toBeNull();
  });
});

describe("ratedRounds, ratingTrend & questionMean", () => {
  it("keeps the last three academic years up to the latest survey year", () => {
    const rounds = [2021, 2022, 2023, 2024].map((year) => evalRound(year, 4, { overall: 3 }));
    expect(ratedRounds(rounds, 2024).map((r) => r.academicYear)).toEqual([2022, 2023, 2024]);
    expect(ratedRounds([evalRound(2020, 10, { overall: 4 })], 2024)).toEqual([]);
  });

  it("pools overall answers per year oldest first and drops years with fewer than five answers", () => {
    const rounds = [
      evalRound(2024, 4, { overall: 4.5 }, { overall: [0, 0, 0, 2, 2] }),
      evalRound(2023, 4, { overall: 2 }, { overall: [1, 2, 1, 0, 0] }),
      evalRound(2023, 2, { overall: 5 }, { overall: [0, 0, 0, 0, 2] }),
    ];
    expect(ratingTrend(rounds)).toEqual([[2023, 3]]);
  });

  it("averages one question weighted by answers", () => {
    const rounds = [evalRound(2023, 10, { workload: 4 }), evalRound(2024, 30, { workload: 3 }), evalRound(2025, 99)];
    expect(questionMean(rounds, "workload")).toBe(3.25);
    expect(questionMean(rounds, "teaching")).toBeNull();
  });
});

describe("missingQuestions", () => {
  const allMeans = Object.fromEntries(QUESTIONS.map((q) => [q, 4]));
  const { teaching: _, ...withoutTeaching } = allMeans;

  it("flags questions missing above threshold while allowing occasional skips and zero-answer rounds", () => {
    const missing = [evalRound(2025, 10, allMeans), evalRound(2026, 10, withoutTeaching), evalRound(2026, 12, withoutTeaching)];
    expect(missingQuestions(missing, 0.1)).toEqual([{ academicYear: 2026, question: "teaching", missing: 2, rounds: 2 }]);
    expect(missingQuestions([evalRound(2025, 10, allMeans), evalRound(2026, 10)], 0.1).map((m) => m.question)).toEqual([...QUESTIONS]);
    expect(
      missingQuestions([...Array.from({ length: 9 }, () => evalRound(2026, 10, allMeans)), evalRound(2026, 10, withoutTeaching)], 0.1),
    ).toEqual([]);
    expect(missingQuestions([evalRound(2026, 10, allMeans), evalRound(2026, 0)], 0.1)).toEqual([]);
  });
});
