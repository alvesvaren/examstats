import { z } from "zod";
import { normalize } from "./names.ts";
import { STUDY_PERIODS, type StudyPeriod } from "./programme-plans.ts";

const examinedRoundSchema = z.object({
  /** Study periods with credits, in calendar order. */
  periods: z.array(z.enum(STUDY_PERIODS)),
  /** The days of the round's exams and re-exams that were not cancelled, in order. */
  exams: z.array(z.iso.date()),
  /** Who examined the round, first to last, each `from` the day Chalmers decided on them. The first has no such day. */
  examiners: z.array(z.object({ from: z.iso.date().optional(), names: z.array(z.string()) })),
});

const courseYearSchema = z.object({
  code: z.string(),
  /** Academic year the rounds started in, so 2024 is 2024/25. */
  academicYear: z.int(),
  /** The rounds that ran, by study period. Empty when none did. */
  rounds: z.array(examinedRoundSchema),
});

/** The committed file that `pnpm programme-plans` writes and `pnpm snapshot` reads. */
export const examinersFileSchema = z.object({
  /** By course code, then by academic year. */
  courseYears: z.array(courseYearSchema),
});

export type ExaminedRound = z.infer<typeof examinedRoundSchema>;
export type ExaminedCourseYear = z.infer<typeof courseYearSchema>;
export type ExaminersFile = z.infer<typeof examinersFileSchema>;

/** Names of examiners by the day of the exam. */
export const examinersByDaySchema = z.record(z.iso.date(), z.array(z.string()));
export type ExaminersByDay = z.infer<typeof examinersByDaySchema>;

/** A day of an academic year, as the calendar years after its first and the month and day. */
type YearDay = readonly [years: number, day: string];

const NEXT_YEAR: YearDay = [1, "09-05"];
/**
 * When each study period starts and when its teaching ends, which its exams follow. Chalmers moves the days a little
 * each year, so each start is in the weeks without exams between the last exam of a study period and the first re-exam
 * after it, and each end of teaching is right before the exam weeks. A study period can so start some days late here,
 * but no exam is on the wrong side in any year since 2021/2022.
 */
const PERIOD_DAYS: Record<StudyPeriod, { start: YearDay; taught: YearDay; end: YearDay }> = {
  LP1: { start: [0, "09-05"], taught: [0, "10-20"], end: [0, "11-08"] },
  LP2: { start: [0, "11-08"], taught: [0, "12-20"], end: [1, "01-25"] },
  LP3: { start: [1, "01-25"], taught: [1, "03-08"], end: [1, "03-26"] },
  LP4: { start: [1, "03-26"], taught: [1, "05-24"], end: [1, "06-20"] },
  Summer: { start: [1, "06-20"], taught: [1, "08-13"], end: NEXT_YEAR },
  Other: { start: [0, "09-05"], taught: NEXT_YEAR, end: NEXT_YEAR },
};

const dayIn = (academicYear: number, [years, day]: YearDay) => `${academicYear + years}-${day}`;
const startOf = (academicYear: number, { periods }: ExaminedRound) => dayIn(academicYear, PERIOD_DAYS[periods[0] ?? "Other"].start);
const teachingEndOf = (academicYear: number, { periods }: ExaminedRound) =>
  dayIn(academicYear, PERIOD_DAYS[periods.at(-1) ?? "Other"].taught);

/** Whether `day` is in the exam weeks that end the round, so its exam is the round's regular one and not a re-exam. */
function endsWith(academicYear: number, round: ExaminedRound, day: string) {
  const { end } = PERIOD_DAYS[round.periods.at(-1) ?? "Other"];
  return teachingEndOf(academicYear, round) < day && day < dayIn(academicYear, end);
}

const examinersAt = ({ examiners }: ExaminedRound, day: string) =>
  examiners.findLast(({ from }) => from === undefined || from <= day)?.names ?? [];

/** Each name once. Chalmers writes some names both with and without their accents. */
const distinct = (names: readonly string[]) =>
  names.filter((name, i) => names.findIndex((other) => normalize(other) === normalize(name)) === i);
const haveSameNames = (a: readonly string[], b: readonly string[]) => normalize(a.join()) === normalize(b.join());

/**
 * The examiners of the rounds that ran in the study periods asked for. Without such a round the answer is certain only
 * when every round of the year had the same examiners, and otherwise empty.
 */
function examinersIn(
  rounds: readonly ExaminedRound[],
  isAsked: (round: ExaminedRound) => boolean,
  namesOf: (round: ExaminedRound) => string[],
) {
  const asked = rounds.filter(isAsked);
  if (asked.length) return distinct(asked.flatMap(namesOf));
  const [first = [], ...others] = rounds.map((round) => distinct(namesOf(round)));
  return others.every((names) => haveSameNames(names, first)) ? first : [];
}

/**
 * Who examined a course round when its teaching ended, which is who its survey was about. A survey names its study
 * periods as "LP1" or "LP2-LP3". Rounds in the same study periods share a survey, so it can have several examiners.
 */
export function examinersOfRound(
  courseYears: readonly ExaminedCourseYear[],
  { academicYear, periods }: { academicYear: number; periods: string | null },
): string[] {
  const rounds = courseYears.find((year) => year.academicYear === academicYear)?.rounds ?? [];
  const surveyed = periods?.split("-") ?? [];
  return examinersIn(
    rounds,
    (round) => round.periods.length > 0 && round.periods[0] === surveyed[0] && round.periods.at(-1) === surveyed.at(-1),
    (round) => examinersAt(round, teachingEndOf(academicYear, round)),
  );
}

/**
 * Who examined a course's exam on `day`, or nobody when chalmers.se lists no exam that day. A round's regular exam can be
 * a re-exam for other rounds, and then it has the examiners of the round it ends. A re-exam that rounds share has the
 * examiners of each. Chalmers lists a re-exam in October under the round that starts later that academic year, but it is
 * for the students of the year before, so it has the examiners of that year's round.
 */
export function examinersOnDate(courseYears: readonly ExaminedCourseYear[], day: string): string[] {
  const listing = courseYears.flatMap(({ academicYear, rounds }) =>
    rounds.filter((round) => round.exams.includes(day)).map((round) => ({ academicYear, round })),
  );
  const started = listing.filter(({ academicYear, round }) => startOf(academicYear, round) <= day);
  const ended = started.filter(({ academicYear, round }) => endsWith(academicYear, round, day));
  if (started.length) return distinct((ended.length ? ended : started).flatMap(({ round }) => examinersAt(round, day)));
  return distinct(
    listing.flatMap(({ academicYear, round }) =>
      examinersIn(
        courseYears.find((year) => year.academicYear === academicYear - 1)?.rounds ?? [],
        ({ periods }) => periods.join() === round.periods.join(),
        (previous) => examinersAt(previous, day),
      ),
    ),
  );
}
