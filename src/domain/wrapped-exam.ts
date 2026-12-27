/** How the wrapped page's exam is taken and marked. The page keeps an `ExamState` and changes it only with `examStep`. */
import type { GRADES } from "./grades.ts";
import type { CurvePoint, WrappedDay } from "./wrapped.ts";
import { LARGE_DAY } from "./wrapped.ts";

export const QUESTION_COUNT = 5;
export const QUESTION_POINTS = 6;
export const MAX_POINTS = QUESTION_COUNT * QUESTION_POINTS;
/** Points for each right answer in the duels, of which a paper has three. */
export const DUEL_POINTS = 2;

/** The grades the exam gives, U first. */
export const EXAM_GRADES = ["U", "3", "4", "5"] as const satisfies readonly (typeof GRADES)[number][];
export type ExamGrade = (typeof EXAM_GRADES)[number];

/** Points each grade takes: 40, 60 and 80% of the paper. */
export const GRADE_LIMITS = { U: 0, "3": 12, "4": 18, "5": 24 } as const satisfies Record<ExamGrade, number>;

export const examGrade = (points: number): ExamGrade => EXAM_GRADES.findLast((grade) => points >= GRADE_LIMITS[grade]) ?? "U";

/** Points missing to the next grade, or null for a 5. */
export function pointsToNextGrade(points: number) {
  const next = EXAM_GRADES.find((grade) => points < GRADE_LIMITS[grade]);
  return next ? { grade: next, points: GRADE_LIMITS[next] - points } : null;
}

export const totalOf = (points: readonly number[]) => points.reduce((sum, p) => sum + p, 0);

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Full points for no error, and none from `zeroAt` on. */
const pointsFor = (error: number, zeroAt: number) => Math.round(QUESTION_POINTS * clamp(1 - error / zeroAt, 0, 1));

/** Share of the exam hall a guess can be off before it gives nothing. */
const HALL_ZERO_AT = 0.4;
/** Share of the results a guess can put in the wrong grade before it gives nothing. */
const SPLIT_ZERO_AT = 0.4;
/** Mean error in pass rate of a drawn curve that gives nothing. */
const CURVE_ZERO_AT = 0.15;

export const hallPoints = (guess: number, answer: number, seats: number) => pointsFor(Math.abs(guess - answer) / seats, HALL_ZERO_AT);

/** Marks a guess of how many got each grade by the share of results it puts in the wrong one. */
export function splitPoints(guess: Readonly<Record<ExamGrade, number>>, answer: Readonly<Record<ExamGrade, number>>) {
  const total = EXAM_GRADES.reduce((sum, grade) => sum + answer[grade], 0);
  const misplaced = EXAM_GRADES.reduce((sum, grade) => sum + Math.abs(guess[grade] - answer[grade]), 0) / 2;
  return pointsFor(misplaced / total, SPLIT_ZERO_AT);
}

/** Marks a drawn curve by its mean distance from the real one. The first point is given, so it does not count. */
export function curvePoints(guess: readonly number[], answer: readonly CurvePoint[]) {
  const drawn = answer.slice(1);
  const error = drawn.reduce((sum, { passRate }, i) => sum + Math.abs((guess[i + 1] ?? 0) - passRate), 0) / drawn.length;
  return pointsFor(error, CURVE_ZERO_AT);
}

/** Marks a day by its share of the busiest day's results. Rounded down, so only the busiest day gives full points. */
export function busyDayPoints(date: string, days: readonly WrappedDay[]) {
  const attempts = days.find((day) => day.date === date)?.attempts ?? 0;
  return Math.floor((QUESTION_POINTS * attempts) / Math.max(...days.map((day) => day.attempts)));
}

export const failRateOf = ({ attempts, passes }: Pick<WrappedDay, "attempts" | "passes">) => 1 - passes / attempts;

/** Marks a day by its fail rate, from none for an ordinary day to full points for the worst. Small days give none. */
export function badDayPoints(date: string, days: readonly WrappedDay[]) {
  const total = days.reduce((sum, { attempts, passes }) => ({ attempts: sum.attempts + attempts, passes: sum.passes + passes }), {
    attempts: 0,
    passes: 0,
  });
  const large = days.filter(({ attempts }) => attempts >= LARGE_DAY);
  const day = large.find((d) => d.date === date);
  if (!day) return 0;
  const usual = failRateOf(total);
  const worst = Math.max(...large.map(failRateOf));
  return pointsFor(worst - failRateOf(day), worst - usual);
}

/** A split of `total` results over the grades, in shares that add up to 1. */
export type Split = Readonly<Record<ExamGrade, number>>;
export const EVEN_SPLIT: Split = { U: 0.25, "3": 0.25, "4": 0.25, "5": 0.25 };

/** Gives `grade` the share `share`. The other grades keep their proportions and share the rest. */
export function setShare(split: Split, grade: ExamGrade, share: number): Split {
  const next = clamp(share, 0, 1);
  const others = 1 - split[grade];
  const scaled = (g: ExamGrade) => (others > 0 ? (split[g] * (1 - next)) / others : (1 - next) / (EXAM_GRADES.length - 1));
  return { U: scaled("U"), "3": scaled("3"), "4": scaled("4"), "5": scaled("5"), [grade]: next };
}

/** The split in whole results that add up to `total`: rounded down, with those left over given to the largest remainders. */
export function splitCounts(split: Split, total: number): Record<ExamGrade, number> {
  const exact = EXAM_GRADES.map((grade) => ({ grade, floor: Math.floor(split[grade] * total), rest: (split[grade] * total) % 1 }));
  const left = Math.round(total - exact.reduce((sum, { floor }) => sum + floor, 0));
  const lucky = new Set(
    exact
      .toSorted((a, b) => b.rest - a.rest)
      .slice(0, left)
      .map(({ grade }) => grade),
  );
  const counts = { U: 0, "3": 0, "4": 0, "5": 0 };
  for (const { grade, floor } of exact) counts[grade] = floor + (lucky.has(grade) ? 1 : 0);
  return counts;
}

/** The regular exam and the re-exam. Each is taken once. */
export type PaperKind = "regular" | "reExam";

export interface ExamResult {
  paper: PaperKind;
  /** Points on each question, in order. */
  points: readonly number[];
  /** How long it took. */
  seconds: number;
}

export type ExamState =
  | { stage: "cover" }
  | {
      stage: "question";
      paper: PaperKind;
      /** Points on the questions handed in so far. */
      points: readonly number[];
      /** The last question handed in is still on show, with its answer. */
      marked: boolean;
      startedAt: number;
      /** The regular exam's result, during the re-exam. */
      earlier: ExamResult | null;
    }
  | { stage: "result"; results: readonly [ExamResult, ...ExamResult[]] };

export type ExamAction = { type: "start"; at: number } | { type: "handIn"; points: number } | { type: "next"; at: number };

export function examStep(state: ExamState, action: ExamAction): ExamState {
  switch (action.type) {
    case "start": {
      const earlier = state.stage === "result" ? state.results[0] : null;
      return {
        stage: "question",
        paper: earlier ? "reExam" : "regular",
        points: [],
        marked: false,
        startedAt: action.at,
        earlier,
      };
    }
    case "handIn":
      if (state.stage !== "question" || state.marked) return state;
      return { ...state, points: [...state.points, action.points], marked: true };
    case "next": {
      if (state.stage !== "question" || !state.marked) return state;
      if (state.points.length < QUESTION_COUNT) return { ...state, marked: false };
      const { paper, points, startedAt, earlier } = state;
      const result: ExamResult = { paper, points, seconds: Math.round((action.at - startedAt) / 1000) };
      return { stage: "result", results: earlier ? [earlier, result] : [result] };
    }
  }
}

/** The result that counts: the one with the most points, as when a Chalmers student retakes an exam for a higher grade. */
export const bestResult = (results: readonly [ExamResult, ...ExamResult[]]) =>
  results.reduce((best, result) => (totalOf(result.points) > totalOf(best.points) ? result : best));
