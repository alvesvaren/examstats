import { z } from "zod";
import { spreadOf, type Frequencies } from "./spread.ts";

/** A rating in one academic year. A tuple, since the list loads thousands of them. */
export const trendPointSchema = z.tuple([z.int(), z.number()]);
export type TrendPoint = z.infer<typeof trendPointSchema>;

/** The standard questions besides the overall impression, which is the rating. */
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
/** Standard questions in Chalmers course surveys. All use the answer scale below. */
export const QUESTIONS = ["overall", ...OTHER_QUESTIONS] as const;
export type OtherQuestion = (typeof OTHER_QUESTIONS)[number];
export const isOtherQuestion = (value: string): value is OtherQuestion => (OTHER_QUESTIONS as readonly string[]).includes(value);
export const isQuestion = (value: string): value is Question => (QUESTIONS as readonly string[]).includes(value);
export type Question = (typeof QUESTIONS)[number];

export const ANSWER_SCALE = { min: 1, max: 5 } as const;
const ANSWER_OPTIONS = ANSWER_SCALE.max - ANSWER_SCALE.min + 1;

/** Workload runs from too low to too high, so the middle is best and it stays out of the score. */
export const BALANCED_WORKLOAD = (ANSWER_SCALE.min + ANSWER_SCALE.max) / 2;

/** The newest academic years of course surveys that the trend in the course list covers, so its rows compare. */
export const LIST_TREND_YEARS = 5;

/** The newest academic years of course surveys that ratings use. Courses change, so older rounds stay out. */
export const RATING_YEARS = 3;

/** Fewer answers than this over all rounds give no rating. */
export const MIN_SCORE_ANSWERS = 5;

const mean = z.number().min(ANSWER_SCALE.min).max(ANSWER_SCALE.max);
/** How many gave each answer, lowest first. */
export const answerCountsSchema = z.array(z.int().nonnegative()).length(ANSWER_OPTIONS);

export const evaluationRoundSchema = z.object({
  /** Academic year the round started in, so 2024 is 2024/25. */
  academicYear: z.int(),
  /** Study periods, such as "LP1" or "LP2-LP3". */
  periods: z.string().nullable(),
  respondents: z.int().nonnegative(),
  answers: z.int().nonnegative(),
  /** Minutes from the course evaluation meeting. */
  minutes: z.url().nullable(),
  means: z.partialRecord(z.enum(QUESTIONS), mean),
  /** How many gave each answer to a question. Missing when the report did not show it. */
  answerCounts: z.partialRecord(z.enum(QUESTIONS), answerCountsSchema),
});

/** The committed file that `pnpm evaluations` writes and `pnpm snapshot` reads. */
export const evaluationFileSchema = z.object({
  fetchedAt: z.iso.datetime(),
  rounds: z.array(evaluationRoundSchema.extend({ code: z.string() })),
});

/** How many gave each answer to the questions with enough answers to score. */
export const surveyAnswersSchema = z.partialRecord(z.enum(QUESTIONS), answerCountsSchema);

export type SurveyAnswers = z.infer<typeof surveyAnswersSchema>;
export type EvaluationRound = z.infer<typeof evaluationRoundSchema>;
export type EvaluationFile = z.infer<typeof evaluationFileSchema>;

/** Recency weight for a round's academic year: 3 for the newest year, 2 for the year before, 1 for older (50% / 33% / 17% across 3 equal years). */
const recencyWeight = (academicYear: number, newestYear: number) => Math.max(1, RATING_YEARS - (newestYear - academicYear));

/** Mean of one question over several rounds, weighted by answers and recency, or null when no round asked it. */
export function questionMean(rounds: readonly EvaluationRound[], question: Question): number | null {
  const asked = rounds.filter((r) => r.means[question] !== undefined && r.answers > 0);
  if (!asked.length) return null;
  const newestYear = Math.max(...asked.map((r) => r.academicYear));
  const totalWeight = asked.reduce((sum, r) => sum + r.answers * recencyWeight(r.academicYear, newestYear), 0);
  return asked.reduce((sum, r) => sum + r.means[question]! * r.answers * recencyWeight(r.academicYear, newestYear), 0) / totalWeight;
}

/** Answer counts per option, lowest first, as values and counts. */
export const answerFrequencies = (counts: readonly number[]): Frequencies => counts.map((count, i) => [ANSWER_SCALE.min + i, count]);

/** Mean answer from answer counts, or null when nobody answered. */
export const meanAnswer = (counts: readonly number[]) => spreadOf(answerFrequencies(counts))?.mean ?? null;

/**
 * Recency-weighted answer counts for a question over the rounds that show it, or null when none does.
 * Rounds from a single academic year keep their raw counts; multiple years weight by {@link recencyWeight}.
 */
export function pooledAnswerCounts(rounds: readonly EvaluationRound[], question: Question): number[] | null {
  const shown = rounds.flatMap((r) => {
    const counts = r.answerCounts[question];
    return counts ? [{ academicYear: r.academicYear, counts }] : [];
  });
  if (!shown.length) return null;
  const newestYear = Math.max(...shown.map((r) => r.academicYear));
  const isSingleYear = shown.every((r) => r.academicYear === newestYear);
  return Array.from({ length: ANSWER_OPTIONS }, (_, i) =>
    shown.reduce((sum, { academicYear, counts }) => sum + counts[i]! * (isSingleYear ? 1 : recencyWeight(academicYear, newestYear)), 0),
  );
}

/** Unweighted number of answers for a question over the rounds that show its answer counts. */
function rawAnswerCount(rounds: readonly EvaluationRound[], question: Question) {
  return rounds.reduce((sum, r) => sum + (r.answerCounts[question]?.reduce((a, b) => a + b, 0) ?? 0), 0);
}

function scoredSpread(rounds: readonly EvaluationRound[], question: Question) {
  const rawCount = rawAnswerCount(rounds, question);
  if (rawCount < MIN_SCORE_ANSWERS) return null;
  const counts = pooledAnswerCounts(rounds, question);
  const spread = counts && spreadOf(answerFrequencies(counts));
  return counts && spread ? { counts, spread, rawCount } : null;
}

/** How many gave each answer to each question over all rounds, leaving out questions too few answered to score. */
export function surveyAnswersOf(rounds: readonly EvaluationRound[]): SurveyAnswers {
  return Object.fromEntries(
    QUESTIONS.flatMap((question) => {
      const scored = scoredSpread(rounds, question);
      return scored ? [[question, scored.counts] as const] : [];
    }),
  );
}

/** The overall impression question over all rounds that show its answers, or null when too few answered. */
export function summarizeEvaluations(rounds: readonly EvaluationRound[]) {
  const scored = scoredSpread(rounds, "overall");
  if (!scored) return null;
  const { count: _, ...stats } = scored.spread;
  const scoredRounds = rounds.filter((r) => r.answerCounts.overall?.some(Boolean)).length;
  return { ...stats, answers: scored.rawCount, rounds: scoredRounds, overallAnswers: scored.counts };
}

/** The rounds of the last `years` academic years up to `latestYear`, the newest year with surveys. */
const roundsOfLast = (rounds: readonly EvaluationRound[], years: number, latestYear: number) =>
  rounds.filter((r) => r.academicYear > latestYear - years);

/** The rounds that count towards the rating when `latestYear` is the newest year with surveys. */
export const ratedRounds = (rounds: readonly EvaluationRound[], latestYear: number) => roundsOfLast(rounds, RATING_YEARS, latestYear);

/**
 * Mean overall impression per academic year, oldest first. Years with too few answers to score are left out. It goes by
 * the means, since many reports of 2014/15 have a mean but no readable chart of the answers.
 */
export function ratingTrend(rounds: readonly EvaluationRound[]): TrendPoint[] {
  const asked = rounds.filter((r) => r.means.overall !== undefined);
  return [...Map.groupBy(asked, (r) => r.academicYear)]
    .flatMap(([year, yearRounds]): TrendPoint[] => {
      const answers = yearRounds.reduce((sum, r) => sum + r.answers, 0);
      const rating = questionMean(yearRounds, "overall");
      return rating !== null && answers >= MIN_SCORE_ANSWERS ? [[year, rating]] : [];
    })
    .toSorted(([a], [b]) => a - b);
}

/** The trend that the course list shows, over the last {@link LIST_TREND_YEARS} academic years up to `latestYear`. */
export const listTrend = (rounds: readonly EvaluationRound[], latestYear: number) =>
  ratingTrend(roundsOfLast(rounds, LIST_TREND_YEARS, latestYear));

/** Splits a trend into runs of consecutive years, so a line breaks where a year has no rating. */
export function yearRuns(trend: readonly TrendPoint[]): TrendPoint[][] {
  const runs: TrendPoint[][] = [];
  for (const point of trend) {
    const run = runs.at(-1);
    if (run?.at(-1)?.[0] === point[0] - 1) run.push(point);
    else runs.push([point]);
  }
  return runs;
}

/** Newest round first, then by study period. */
export const compareRounds = (a: EvaluationRound, b: EvaluationRound) =>
  b.academicYear - a.academicYear || (b.periods ?? "").localeCompare(a.periods ?? "");

/**
 * Standard questions missing from more than `maxShare` of the answered rounds of an academic year. Every answered
 * round has had every standard question, so a high share means the survey reworded a question and the crawl no
 * longer recognises it.
 */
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
