import { describe, expect, it } from "vitest";
import {
  missingQuestions,
  overallScaleOf,
  pooledAnswerCounts,
  questionMean,
  QUESTIONS,
  ratedRounds,
  ratingTrend,
  summarizeEvaluations,
  surveyAnswersOf,
  type EvaluationRound,
} from "./evaluation.ts";
import { evalRound } from "./test-fixtures.ts";

const round = (
  academicYear: number,
  answers: number,
  means: EvaluationRound["means"],
  overallAnswers: number[] | null = null,
): EvaluationRound =>
  evalRound({
    academicYear,
    respondents: answers * 3,
    answers,
    means,
    answerCounts: overallAnswers ? { overall: overallAnswers } : {},
  });

describe("summarizeEvaluations", () => {
  it("weights newer academic years higher when pooling overall answers", () => {
    const rounds = [round(2023, 4, { overall: 2 }, [1, 2, 1, 0, 0]), round(2024, 4, { overall: 4.5 }, [0, 0, 0, 2, 2])];
    // 2023 gets weight 2, 2024 gets weight 3 -> [2, 4, 2, 6, 6] (20 weighted, 8 real answers)
    expect(summarizeEvaluations(rounds)).toEqual({
      mean: 3.5,
      median: 4,
      sd: Math.sqrt(1.85),
      answers: 8,
      rounds: 2,
      overallAnswers: [2, 4, 2, 6, 6],
    });
  });

  it("gives the newest year 50% weight across three equally sized years (3:2:1)", () => {
    const rounds = [
      round(2022, 10, { overall: 1 }, [10, 0, 0, 0, 0]),
      round(2023, 10, { overall: 3 }, [0, 0, 10, 0, 0]),
      round(2024, 10, { overall: 5 }, [0, 0, 0, 0, 10]),
    ];
    // Weights 1, 2, 3 -> mean = (1*1 + 2*3 + 3*5) / 6 = 22 / 6
    const result = summarizeEvaluations(rounds);
    expect(result?.mean).toBeCloseTo(22 / 6);
    expect(result?.answers).toBe(30);
    expect(result?.overallAnswers).toEqual([10, 0, 20, 0, 30]);
  });

  it("leaves out rounds that do not show the overall answers", () => {
    const rounds = [round(2023, 50, { overall: 1 }), round(2024, 6, { overall: 4 }, [0, 0, 0, 6, 0])];
    expect(summarizeEvaluations(rounds)).toEqual({ mean: 4, median: 4, sd: 0, answers: 6, rounds: 1, overallAnswers: [0, 0, 0, 6, 0] });
  });

  it("gives no rating below five answers", () => {
    expect(summarizeEvaluations([round(2024, 2, {}, [0, 0, 0, 0, 2]), round(2025, 2, {}, [0, 0, 0, 0, 2])])).toBeNull();
    expect(summarizeEvaluations([])).toBeNull();
  });
});

describe("surveyAnswersOf", () => {
  it("pools each question over the rounds by recency and leaves out questions with fewer than five real answers", () => {
    const rounds = [
      { ...round(2023, 3, {}), answerCounts: { overall: [0, 0, 1, 1, 1], workload: [0, 0, 1, 1, 1] } },
      { ...round(2024, 2, {}), answerCounts: { overall: [0, 0, 0, 2, 0], teaching: [0, 0, 0, 2, 0] } },
    ];
    expect(surveyAnswersOf(rounds)).toEqual({ overall: [0, 0, 2, 8, 2] });
  });
});

describe("ratedRounds", () => {
  it("keeps the last three academic years up to the newest year with surveys", () => {
    const rounds = [2021, 2022, 2023, 2024].map((year) => round(year, 4, { overall: 3 }));
    expect(ratedRounds(rounds, 2024).map((r) => r.academicYear)).toEqual([2022, 2023, 2024]);
  });

  it("keeps nothing of a course whose surveys are all older", () => {
    expect(ratedRounds([round(2020, 10, { overall: 4 })], 2024)).toEqual([]);
  });
});

describe("ratingTrend", () => {
  it("pools the overall answers of each academic year, oldest first", () => {
    const rounds = [
      round(2024, 4, { overall: 4.5 }, [0, 0, 0, 2, 2]),
      round(2023, 4, { overall: 2 }, [1, 2, 1, 0, 0]),
      round(2023, 2, { overall: 5 }, [0, 0, 0, 0, 2]),
    ];
    // 2023: 1, 2, 2, 3, 5, 5. 2024 has too few answers.
    expect(ratingTrend(rounds)).toEqual([[2023, 3]]);
  });

  it("leaves out years with fewer than five answers", () => {
    expect(ratingTrend([round(2024, 4, { overall: 4.5 }, [0, 0, 0, 2, 2])])).toEqual([]);
  });
});

describe("pooledAnswerCounts", () => {
  it("adds up the recency-weighted answers to one question over the rounds that show them", () => {
    const rounds = [
      { ...round(2023, 3, {}), answerCounts: { workload: [0, 0, 1, 1, 1] } },
      { ...round(2024, 2, {}), answerCounts: { workload: [0, 0, 2, 0, 0], teaching: [0, 0, 0, 2, 0] } },
      round(2025, 40, {}),
    ];
    expect(pooledAnswerCounts(rounds, "workload")).toEqual([0, 0, 8, 2, 2]);
    expect(pooledAnswerCounts(rounds, "assessment")).toBeNull();
  });
});

describe("questionMean", () => {
  it("averages one question over the rounds that asked it, weighted by answers and recency", () => {
    const rounds = [round(2023, 10, { workload: 4 }), round(2024, 30, { workload: 3 }), round(2025, 99, {})];
    expect(questionMean(rounds, "workload")).toBeCloseTo(35 / 11);
    expect(questionMean(rounds, "teaching")).toBeNull();
  });
});

describe("missingQuestions", () => {
  const allMeans = Object.fromEntries(QUESTIONS.map((q) => [q, 4]));
  const { teaching: _, ...withoutTeaching } = allMeans;

  it("finds a question no round of a year has, as when the survey renames it", () => {
    const rounds = [round(2025, 10, allMeans), round(2026, 10, withoutTeaching), round(2026, 12, withoutTeaching)];
    expect(missingQuestions(rounds, 0.1)).toEqual([{ academicYear: 2026, question: "teaching", missing: 2, rounds: 2 }]);
  });

  it("asks a question only of the years since the survey template that added it", () => {
    const { relevance: _relevance, collaboration: _collaboration, ...oldTemplate } = allMeans;
    const { relevance: _onlyRelevance, ...withoutRelevance } = allMeans;
    const rounds = [round(2025, 10, oldTemplate), round(2026, 10, withoutRelevance), round(2026, 12, withoutRelevance)];
    expect(missingQuestions(rounds, 0.1)).toEqual([{ academicYear: 2026, question: "relevance", missing: 2, rounds: 2 }]);
  });

  it("finds every question in a year where no round matched any", () => {
    const missing = missingQuestions([round(2025, 10, allMeans), round(2026, 10, {})], 0.1);
    expect(missing.map((m) => m.question)).toEqual([...QUESTIONS]);
  });

  it("allows a few rounds without a question", () => {
    const rounds = [...Array.from({ length: 9 }, () => round(2026, 10, allMeans)), round(2026, 10, withoutTeaching)];
    expect(missingQuestions(rounds, 0.1)).toEqual([]);
  });

  it("ignores rounds nobody answered", () => {
    expect(missingQuestions([round(2026, 10, allMeans), round(2026, 0, {})], 0.1)).toEqual([]);
  });
});

describe("overallScaleOf", () => {
  it("names the scale the overall question had in every round, or null when the rounds mix templates", () => {
    expect(overallScaleOf([round(2024, 10, {}), round(2025, 10, {})])).toBe("impression");
    expect(overallScaleOf([round(2026, 10, {})])).toBe("agreement");
    expect(overallScaleOf([round(2025, 10, {}), round(2026, 10, {})])).toBeNull();
  });
});
