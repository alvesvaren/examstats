import { GRADES, attemptsOf, type GradeCounts } from "./grades.ts";

/** Places one column per sitting across `width`: `minWidth` plus a share of the rest by attempts. */
export function layoutColumns<T extends { attempts: number }>(
  items: readonly T[],
  { width, gap, minWidth }: { width: number; gap: number; minWidth: number },
) {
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

/** Where each year starts and where its label goes; the newest year always gets a label. */
export function yearMarks(
  columns: readonly { item: { date: string }; x: number }[],
  { width, labelWidth }: { width: number; labelWidth: number },
) {
  const starts = [...Map.groupBy(columns, ({ item }) => item.date.slice(0, 4))].map(([year, [first]]) => ({ year, x: first!.x }));
  let nextLabel = width;
  return starts
    .toReversed()
    .map(({ year, x }, index) => {
      const labelX = x + labelWidth <= nextLabel ? x : index === 0 ? Math.max(0, width - labelWidth) : null;
      nextLabel = labelX ?? nextLabel;
      return { year, x, labelX };
    })
    .toReversed();
}

/** Grade segments as shares from 0 at the bottom (U) to 1 at the top (highest grade). */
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
