import { GRADES, attemptsOf, type GradeCounts } from "./grades.ts";

interface LayoutOptions {
  width: number;
  gap: number;
  minWidth: number;
}

/** Places one column per sitting across `width`. Each column gets `minWidth` plus a share of the rest by attempts. */
export function layoutColumns<T extends { attempts: number }>(items: readonly T[], { width, gap, minWidth }: LayoutOptions) {
  const total = items.reduce((sum, item) => sum + item.attempts, 0);
  const spare = Math.max(0, width - gap * (items.length - 1) - minWidth * items.length);
  let x = 0;
  return items.map((item) => {
    const columnWidth = minWidth + (total ? (spare * item.attempts) / total : spare / items.length);
    const column = { item, x, width: columnWidth };
    x += columnWidth + gap;
    return column;
  });
}

interface YearMarkOptions {
  width: number;
  /** The width of a label with the space around it. */
  labelWidth: number;
}

/**
 * Where each year starts, at its first column, and where its label goes. A label never moves to a later exam, which
 * would make the exams before it read as the year before. A year without room for its label goes without, and the
 * newest year always has one, moved in from the right edge when the chart ends too soon.
 */
export function yearMarks(columns: readonly { item: { date: string }; x: number }[], { width, labelWidth }: YearMarkOptions) {
  const starts = [...Map.groupBy(columns, ({ item }) => item.date.slice(0, 4))].map(([year, [first]]) => ({ year, x: first!.x }));
  let nextLabel = width;
  return starts
    .toReversed()
    .map(({ year, x }, index) => {
      const fits = x + labelWidth <= nextLabel;
      const labelX = fits ? x : index === 0 ? Math.max(0, width - labelWidth) : null;
      nextLabel = labelX ?? nextLabel;
      return { year, x, labelX };
    })
    .toReversed();
}

/** Grade segments as shares from 0 at the bottom to 1 at the top, U at the bottom and the highest grade on top. */
export function stackSegments(counts: GradeCounts) {
  const attempts = attemptsOf(counts);
  let start = 0;
  return GRADES.filter((grade) => counts[grade] > 0).map((grade) => {
    const end = start + counts[grade] / attempts;
    const segment = { grade, start, end };
    start = end;
    return segment;
  });
}
