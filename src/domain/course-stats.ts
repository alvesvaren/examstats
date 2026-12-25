import { z } from "zod";
import { attemptsOf, gradeCountsSchema, passRateOf, sumCounts, type GradeCounts } from "./grades.ts";
import type { Named } from "./names.ts";

const sittingSchema = z.object({ date: z.iso.date(), grades: gradeCountsSchema });

export const partSchema = z.object({
  /** Swedish part type from stats.ftek.se, such as "Tentamen" or "Laboration, del A". */
  type: z.string(),
  code: z.string(),
  sittings: z.array(sittingSchema),
});

export const resultsFileSchema = z.object({
  programmes: z.record(z.string(), z.string()),
  courses: z.array(z.object({ code: z.string(), name: z.string(), programme: z.string().nullable(), parts: z.array(partSchema) })),
});

export type Sitting = z.infer<typeof sittingSchema>;
export type Part = z.infer<typeof partSchema>;
export type ResultsFile = z.infer<typeof resultsFileSchema>;

/** Academic years start in September, so an August retake belongs to the year before. */
const ACADEMIC_YEAR_START_MONTH = 9;
export const RECENT_YEARS = 3;
export const DAY_MS = 86_400_000;
const ENDED_AFTER_DAYS = 548;
/** A sitting smaller than this share of the median sitting is a straggler, not "the latest exam". */
const LATEST_EXAM_MIN_SHARE = 0.25;
const LATEST_EXAM_MIN_ATTEMPTS = 5;
const EXAM_TYPE = /^(Tentamen|Hemtentamen|Muntlig tentamen)\b/;

const academicYear = (isoDate: string) => {
  const [year = 0, month = 0] = isoDate.split("-").map(Number);
  return month >= ACADEMIC_YEAR_START_MONTH ? year : year - 1;
};

export const isExam = (part: Pick<Part, "type">) => EXAM_TYPE.test(part.type);
const partAttempts = (part: Part) => part.sittings.reduce((sum, s) => sum + attemptsOf(s.grades), 0);
const orderParts = (parts: readonly Part[]) =>
  parts.toSorted((a, b) => Number(isExam(b)) - Number(isExam(a)) || partAttempts(b) - partAttempts(a));

/** Groups results by module code under each module's newest name, summing same-day sittings, exams first. */
export function partsOf(results: readonly { type: string; code: string; date: string; grades: GradeCounts }[]): Part[] {
  const byCode = Map.groupBy(
    results.filter((r) => attemptsOf(r.grades) > 0),
    (r) => r.code,
  );
  return orderParts(
    [...byCode].map(([code, group]) => {
      const sorted = group.toSorted((a, b) => a.date.localeCompare(b.date));
      const sittings = [...Map.groupBy(sorted, (r) => r.date)].map(([date, same]) => ({
        date,
        grades: sumCounts(same.map((r) => r.grades)),
      }));
      return { type: sorted.at(-1)!.type, code, sittings };
    }),
  );
}

/** Newest non-straggler sitting of a part (oldest first), or null without sittings. */
export function latestExam(sittings: readonly Sitting[]) {
  const sizes = sittings.map((s) => attemptsOf(s.grades)).toSorted((a, b) => a - b);
  const floor = Math.max(LATEST_EXAM_MIN_ATTEMPTS, (sizes[Math.floor(sizes.length / 2)] ?? 0) * LATEST_EXAM_MIN_SHARE);
  const sitting = sittings.findLast((s) => attemptsOf(s.grades) >= floor) ?? sittings.at(-1);
  return sitting ? { date: sitting.date, passRate: passRateOf(sitting.grades) ?? 0, attempts: attemptsOf(sitting.grades) } : null;
}

/** Ended when no plan has it this year and chalmers.se discontinued it or it has no results for 18 months. */
export const hasEnded = (lastResult: string | null, { planned, discontinued }: { planned: boolean; discontinued: boolean }, today: Date) =>
  !planned && (discontinued || !lastResult || (today.getTime() - Date.parse(lastResult)) / DAY_MS > ENDED_AFTER_DAYS);

/** Exam results summary over the main part's last {@link RECENT_YEARS} finished academic years with results. */
export function summarizeCourse(course: Named & { code: string; programme: string | null }, parts: readonly Part[], today: Date) {
  const [main] = orderParts(parts);
  const lastResult =
    parts
      .flatMap((p) => p.sittings.map((s) => s.date))
      .toSorted()
      .at(-1) ?? null;
  const sittings = (main?.sittings ?? []).map((s) => ({ year: academicYear(s.date), grades: s.grades }));
  const currentYear = academicYear(today.toISOString().slice(0, 10));
  const finished = sittings.map((s) => s.year).filter((y) => y < currentYear);
  const anchor = finished.length ? Math.max(...finished) : Math.max(currentYear, ...sittings.map((s) => s.year));
  const recent = sittings.filter((s) => s.year > anchor - RECENT_YEARS && s.year <= anchor);
  const recentGrades = sumCounts(recent.map((s) => s.grades));
  const recentYears = new Set(recent.map((s) => s.year)).size;
  return { ...course, recentGrades, attemptsPerYear: recentYears ? Math.round(attemptsOf(recentGrades) / recentYears) : 0, lastResult };
}
