import { describe, expect, it } from "vitest";
import { spreadOf } from "./spread.ts";

describe("spreadOf", () => {
  it("computes mean, median (averaging middle pair when even), population SD, and null when empty", () => {
    expect(
      spreadOf([
        [1, 1],
        [3, 2],
        [5, 1],
      ]),
    ).toEqual({ mean: 3, median: 3, sd: Math.sqrt(2), count: 4 });
    expect(
      spreadOf([
        [3, 1],
        [4, 0],
        [5, 1],
      ]),
    ).toEqual({ mean: 4, median: 4, sd: 1, count: 2 });
    expect(
      spreadOf([
        [4, 3],
        [5, 3],
      ])?.median,
    ).toBe(4.5);
    expect(
      spreadOf([
        [3, 0],
        [4, 0],
      ]),
    ).toBeNull();
    expect(spreadOf([])).toBeNull();
  });
});
