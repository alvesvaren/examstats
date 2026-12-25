import { z } from "zod";
import { spreadOf, type Frequencies } from "./spread.ts";

/** Rating in one academic year, as a tuple since the list loads thousands of them. */
export const trendPointSchema = z.tuple([z.int(), z.number()]);
export type TrendPoint = z.infer<typeof trendPointSchema>;

export const OTHER_QUESTIONS = [
  "teaching",
  "structure",
  "literature",
  "assessment",
  "administration",
  "learningOutcomes",
  "prerequisites",
  "workload",
] as const;
export const QUESTIONS = ["overall", ...OTHER_QUESTIONS] as const;
export type OtherQuestion = (typeof OTHER_QUESTIONS)[number];
export type Question = (typeof QUESTIONS)[number];
export const isOtherQuestion = (value: string): value is OtherQuestion => (OTHER_QUESTIONS as readonly string[]).includes(value);
export const isQuestion = (value: string): value is Question => (QUESTIONS as readonly string[]).includes(value);

export const ANSWER_SCALE = { min: 1, max: 5 } as const;
const ANSWER_OPTIONS = ANSWER_SCALE.max - ANSWER_SCALE.min + 1;
/** Workload runs from too low to too high, so the middle is best and it stays out of the score. */
export const BALANCED_WORKLOAD = (ANSWER_SCALE.min + ANSWER_SCALE.max) / 2;
export const EVALUATION_YEARS = 5;
export const RATING_YEARS = 3;
const MIN_SCORE_ANSWERS = 5;

const questionEnum = z.enum(QUESTIONS);
const nonNegInt = z.int().nonnegative();
const answerCountsSchema = z.array(nonNegInt).length(ANSWER_OPTIONS);
export const surveyAnswersSchema = z.partialRecord(questionEnum, answerCountsSchema);

export const evaluationRoundSchema = z.object({
  academicYear: z.int(),
  periods: z.string().nullable(),
  respondents: nonNegInt,
  answers: nonNegInt,
  minutes: z.url().nullable(),
  means: z.partialRecord(questionEnum, z.number().min(ANSWER_SCALE.min).max(ANSWER_SCALE.max)),
  answerCounts: surveyAnswersSchema,
});

export const evaluationFileSchema = z.object({
  fetchedAt: z.iso.datetime(),
  rounds: z.array(evaluationRoundSchema.extend({ code: z.string() })),
});

export type SurveyAnswers = z.infer<typeof surveyAnswersSchema>;
export type EvaluationRound = z.infer<typeof evaluationRoundSchema>;
export type EvaluationFile = z.infer<typeof evaluationFileSchema>;

/** Mean of one question over several rounds, weighted by answers, or null when no round asked it. */
export function questionMean(rounds: readonly EvaluationRound[], question: Question): number | null {
  const asked = rounds.filter((r) => r.means[question] !== undefined && r.answers > 0);
  const answers = asked.reduce((sum, r) => sum + r.answers, 0);
  return answers ? asked.reduce((sum, r) => sum + r.means[question]! * r.answers, 0) / answers : null;
}

export const answerFrequencies = (counts: readonly number[]): Frequencies => counts.map((count, i) => [ANSWER_SCALE.min + i, count]);
export const meanAnswer = (counts: readonly number[]) => spreadOf(answerFrequencies(counts))?.mean ?? null;

/** Pooled answer counts over rounds that show `question`, or null when none does. */
export function pooledAnswerCounts(rounds: readonly EvaluationRound[], question: Question): number[] | null {
  const shown = rounds.flatMap((r) => (r.answerCounts[question] ? [r.answerCounts[question]] : []));
  return shown.length ? Array.from({ length: ANSWER_OPTIONS }, (_, i) => shown.reduce((sum, c) => sum + c[i]!, 0)) : null;
}

const scoredSpread = (counts: readonly number[] | null) => {
  const spread = counts && spreadOf(answerFrequencies(counts));
  return spread && spread.count >= MIN_SCORE_ANSWERS ? spread : null;
};

/** Pooled answer counts per question with at least {@link MIN_SCORE_ANSWERS} answers. */
export const surveyAnswersOf = (rounds: readonly EvaluationRound[]): SurveyAnswers =>
  Object.fromEntries(
    QUESTIONS.flatMap((q) => {
      const counts = pooledAnswerCounts(rounds, q);
      return scoredSpread(counts) ? [[q, counts!] as const] : [];
    }),
  );

/** Overall impression spread over rounds that show its answers, or null when too few answered. */
export function summarizeEvaluations(rounds: readonly EvaluationRound[]) {
  const overallAnswers = pooledAnswerCounts(rounds, "overall");
  const spread = scoredSpread(overallAnswers);
  if (!overallAnswers || !spread) return null;
  const { count: answers, ...stats } = spread;
  return { ...stats, answers, rounds: rounds.filter((r) => r.answerCounts.overall?.some(Boolean)).length, overallAnswers };
}

export const ratedRounds = (rounds: readonly EvaluationRound[], latestYear: number) =>
  rounds.filter((r) => r.academicYear > latestYear - RATING_YEARS);

/** Mean overall impression per academic year, oldest first, leaving out years with too few answers. */
export const ratingTrend = (rounds: readonly EvaluationRound[]): TrendPoint[] =>
  [...Map.groupBy(rounds, (r) => r.academicYear)]
    .flatMap(([year, yearRounds]): TrendPoint[] => {
      const spread = scoredSpread(pooledAnswerCounts(yearRounds, "overall"));
      return spread ? [[year, spread.mean]] : [];
    })
    .toSorted(([a], [b]) => a - b);

export const compareRounds = (a: EvaluationRound, b: EvaluationRound) =>
  b.academicYear - a.academicYear || (b.periods ?? "").localeCompare(a.periods ?? "");

/** Standard questions missing from more than `maxShare` of answered rounds in an academic year. */
export function missingQuestions(rounds: readonly EvaluationRound[], maxShare: number) {
  const answered = Map.groupBy(
    rounds.filter((r) => r.answers > 0),
    (r) => r.academicYear,
  );
  return [...answered].flatMap(([academicYear, yearRounds]) =>
    QUESTIONS.flatMap((question) => {
      const missing = yearRounds.filter((r) => r.means[question] === undefined).length;
      return missing > yearRounds.length * maxShare ? [{ academicYear, question, missing, rounds: yearRounds.length }] : [];
    }),
  );
}
