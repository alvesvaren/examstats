import { describe, expect, it } from "vitest";
import { emptyCounts } from "./grades.ts";
import { layoutColumns, stackSegments, yearMarks } from "./timeline.ts";

describe("layoutColumns", () => {
  const sittings = [100, 300, 0.5].map((attempts, i) => ({ date: `2025-0${i + 1}-01`, attempts }));

  it("fills the width with gaps between columns and widths proportional to attempts", () => {
    const columns = layoutColumns(sittings, { width: 1000, gap: 2, minWidth: 3 });
    const last = columns.at(-1)!;
    expect(last.x + last.width).toBeCloseTo(1000);
    expect(columns[1]!.width - 3).toBeCloseTo(3 * (columns[0]!.width - 3));
  });

  it("keeps tiny sittings visible", () => {
    const columns = layoutColumns(sittings, { width: 1000, gap: 2, minWidth: 3 });
    expect(columns[2]!.width).toBeGreaterThanOrEqual(3);
  });
});

/** Columns by the day of their exam. */
const columns = (dates: Record<string, number>) => Object.entries(dates).map(([date, x]) => ({ item: { date }, x }));

describe("yearMarks", () => {
  const options = { width: 300, labelWidth: 34 };

  it("marks and labels each year at its first exam", () => {
    expect(yearMarks(columns({ "2024-01-10": 0, "2024-08-20": 60, "2025-01-12": 120, "2025-03-20": 180 }), options)).toEqual([
      { year: "2024", x: 0, labelX: 0 },
      { year: "2025", x: 120, labelX: 120 },
    ]);
  });

  it("marks a year without room for its label without one, instead of labelling a later exam", () => {
    expect(yearMarks(columns({ "2024-01-10": 0, "2025-01-12": 200, "2025-03-20": 210, "2026-01-10": 225 }), options)).toEqual([
      { year: "2024", x: 0, labelX: 0 },
      { year: "2025", x: 200, labelX: null },
      { year: "2026", x: 225, labelX: 225 },
    ]);
  });

  it("always labels the newest year, moving its label into the chart", () => {
    expect(yearMarks(columns({ "2025-08-12": 240, "2026-01-10": 290 }), options)).toEqual([
      { year: "2025", x: 240, labelX: null },
      { year: "2026", x: 290, labelX: 266 },
    ]);
  });
});

describe("stackSegments", () => {
  it("stacks U at the bottom and 5 at the top, as shares of the whole", () => {
    const segments = stackSegments({ ...emptyCounts(), U: 2, "3": 1, "5": 1 });
    expect(segments).toEqual([
      { grade: "U", start: 0, end: 0.5 },
      { grade: "3", start: 0.5, end: 0.75 },
      { grade: "5", start: 0.75, end: 1 },
    ]);
  });
});
