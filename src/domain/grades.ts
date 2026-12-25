import { z } from "zod";
import { spreadOf } from "./spread.ts";

/** Display order everywhere: fail first, then passing grades from lowest to highest. */
export const GRADES = ["U", "3", "4", "5", "G", "VG", "TG"] as const;
export type Grade = (typeof GRADES)[number];

const count = z.int().nonnegative();
export const gradeCountsSchema = z.object({ U: count, 3: count, 4: count, 5: count, G: count, VG: count, TG: count });
export type GradeCounts = z.infer<typeof gradeCountsSchema>;

const NUMERIC_GRADES = ["3", "4", "5"] as const satisfies readonly Grade[];

export const emptyCounts = (): GradeCounts => ({ U: 0, "3": 0, "4": 0, "5": 0, G: 0, VG: 0, TG: 0 });

export const sumCounts = (list: readonly GradeCounts[]): GradeCounts =>
  list.reduce((sum, counts) => {
    for (const grade of GRADES) sum[grade] += counts[grade];
    return sum;
  }, emptyCounts());

export const attemptsOf = (counts: GradeCounts) => GRADES.reduce((sum, grade) => sum + counts[grade], 0);

/** Share of attempts that passed, or null when there are no attempts. */
export const passRateOf = (counts: GradeCounts): number | null => {
  const attempts = attemptsOf(counts);
  return attempts ? (attempts - counts.U) / attempts : null;
};

/** Mean, median and spread of grades 3 to 5, or null without numeric grades. */
export const gradeSpreadOf = (counts: GradeCounts) => spreadOf(NUMERIC_GRADES.map((grade) => [Number(grade), counts[grade]]));

export const averageGradeOf = (counts: GradeCounts) => gradeSpreadOf(counts)?.mean ?? null;
