import { describe, expect, it } from "vitest";
import { grades } from "./test-fixtures.ts";
import { layoutColumns, stackSegments, yearMarks } from "./timeline.ts";

describe("layoutColumns", () => {
  it("fills width proportionally with gaps while keeping tiny sittings visible", () => {
    const sittings = [100, 300, 0.5].map((attempts, i) => ({ date: `2025-0${i + 1}-01`, attempts }));
    const cols = layoutColumns(sittings, { width: 1000, gap: 2, minWidth: 3 });
    expect(cols.at(-1)!.x + cols.at(-1)!.width).toBeCloseTo(1000);
    expect(cols[1]!.width - 3).toBeCloseTo(3 * (cols[0]!.width - 3));
    expect(cols[2]!.width).toBeGreaterThanOrEqual(3);
  });
});

const columns = (dates: Record<string, number>) => Object.entries(dates).map(([date, x]) => ({ item: { date }, x }));

describe("yearMarks", () => {
  const opts = { width: 300, labelWidth: 34 };

  it.each<[string, Record<string, number>, ReturnType<typeof yearMarks>]>([
    [
      "labels each year at its first exam",
      { "2024-01-10": 0, "2024-08-20": 60, "2025-01-12": 120, "2025-03-20": 180 },
      [
        { year: "2024", x: 0, labelX: 0 },
        { year: "2025", x: 120, labelX: 120 },
      ],
    ],
    [
      "drops crowded year labels instead of moving to a later exam",
      { "2024-01-10": 0, "2025-01-12": 200, "2025-03-20": 210, "2026-01-10": 225 },
      [
        { year: "2024", x: 0, labelX: 0 },
        { year: "2025", x: 200, labelX: null },
        { year: "2026", x: 225, labelX: 225 },
      ],
    ],
    [
      "always labels the newest year by shifting it inside the chart",
      { "2025-08-12": 240, "2026-01-10": 290 },
      [
        { year: "2025", x: 240, labelX: null },
        { year: "2026", x: 290, labelX: 266 },
      ],
    ],
  ])("%s", (_, dates, expected) => {
    expect(yearMarks(columns(dates), opts)).toEqual(expected);
  });
});

describe("stackSegments", () => {
  it("stacks U at bottom and 5 at top as shares of the whole", () => {
    expect(stackSegments(grades({ U: 2, "3": 1, "5": 1 }))).toEqual([
      { grade: "U", start: 0, end: 0.5 },
      { grade: "3", start: 0.5, end: 0.75 },
      { grade: "5", start: 0.75, end: 1 },
    ]);
  });
});
