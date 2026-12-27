import { describe, expect, it } from "vitest";
import { examinersOfRound, examinersOnDate, type ExaminedCourseYear, type ExaminedRound } from "./examiners.ts";

const round = (periods: ExaminedRound["periods"], examiners: string | ExaminedRound["examiners"], exams: string[] = []): ExaminedRound => ({
  periods,
  exams,
  examiners: typeof examiners === "string" ? [{ names: [examiners] }] : examiners,
});
const courseYear = (academicYear: number, ...rounds: ExaminedRound[]): ExaminedCourseYear => ({ code: "TMA227", academicYear, rounds });

describe("examinersOnDate", () => {
  it("names the examiner of the round that lists the exam", () => {
    const years = [courseYear(2023, round(["LP2"], "Ada", ["2024-01-10"])), courseYear(2024, round(["LP2"], "Grace", ["2025-01-10"]))];
    expect(examinersOnDate(years, "2024-01-10")).toEqual(["Ada"]);
    expect(examinersOnDate(years, "2025-01-10")).toEqual(["Grace"]);
  });

  it("has nobody for a day without a listed exam", () => {
    expect(examinersOnDate([courseYear(2024, round(["LP2"], "Ada", ["2025-01-10"]))], "2025-01-11")).toEqual([]);
  });

  describe("a re-exam before its round starts", () => {
    const october = round(["LP4"], "New", ["2022-10-07", "2023-06-02"]);

    it("has the examiner of the year before", () => {
      const years = [courseYear(2021, round(["LP4"], "Old", ["2022-06-03", "2022-08-24"])), courseYear(2022, october)];
      expect(examinersOnDate(years, "2022-10-07")).toEqual(["Old"]);
      expect(examinersOnDate(years, "2023-06-02")).toEqual(["New"]);
    });

    it("has the examiner of the same study periods the year before, when its rounds had different ones", () => {
      const years = [courseYear(2021, round(["LP1"], "Autumn"), round(["LP4"], "Spring")), courseYear(2022, october)];
      expect(examinersOnDate(years, "2022-10-07")).toEqual(["Spring"]);
    });

    it("has nobody when no round of the year before tells", () => {
      const others = courseYear(2021, round(["LP1"], "Autumn"), round(["LP2"], "Winter"));
      expect(examinersOnDate([others, courseYear(2022, october)], "2022-10-07")).toEqual([]);
      expect(examinersOnDate([courseYear(2020, round(["LP4"], "Older")), courseYear(2022, october)], "2022-10-07")).toEqual([]);
    });

    it("has the examiner of a round that has started, when the same day is that round's exam", () => {
      const years = [
        courseYear(2021, round(["LP4"], "Old")),
        courseYear(2022, round(["LP1"], "Autumn", ["2022-10-25"]), round(["LP4"], "New", ["2022-10-25"])),
      ];
      expect(examinersOnDate(years, "2022-10-25")).toEqual(["Autumn"]);
    });
  });

  it("goes by who was the examiner that day when it changed after the teaching", () => {
    const changed = [{ names: ["Before"] }, { from: "2025-03-17", names: ["After"] }];
    const years = [courseYear(2024, round(["LP1", "LP2"], changed, ["2025-01-18", "2025-08-21"]))];
    expect(examinersOnDate(years, "2025-01-18")).toEqual(["Before"]);
    expect(examinersOnDate(years, "2025-08-21")).toEqual(["After"]);
  });

  it("names every examiner of the rounds that share a re-exam, each once", () => {
    const august = ["2025-08-28"];
    const years = [courseYear(2024, round(["LP1"], "Rocío", august), round(["LP2"], "Rocio", august), round(["LP3"], "Peter", august))];
    expect(examinersOnDate(years, "2025-08-28")).toEqual(["Rocío", "Peter"]);
  });
});

describe("an exam day that several rounds list", () => {
  const shared = ["2025-10-28", "2026-01-13", "2026-03-19", "2026-06-01", "2026-08-28"];
  const years = [
    courseYear(
      2025,
      round(["LP1"], "First", shared),
      round(["LP2"], "Second", shared),
      round(["LP3"], "Third", shared),
      round(["LP4"], "Fourth", shared),
    ),
  ];

  it.each([
    ["2025-10-28", "First"],
    ["2026-01-13", "Second"],
    ["2026-03-19", "Third"],
    ["2026-06-01", "Fourth"],
  ])("names only the examiner of the round that %s ends", (day, name) => {
    expect(examinersOnDate(years, day)).toEqual([name]);
  });

  it("names everyone in August, when it is a re-exam for all", () => {
    expect(examinersOnDate(years, "2026-08-28")).toEqual(["First", "Second", "Third", "Fourth"]);
  });

  it("names everyone in April, which is too early for the exam of LP4", () => {
    const april = [courseYear(2025, round(["LP2"], "Second", ["2026-04-09"]), round(["LP4"], "Fourth", ["2026-04-09"]))];
    expect(examinersOnDate(april, "2026-04-09")).toEqual(["Second", "Fourth"]);
  });

  it("goes by the last study period of a round that runs over several", () => {
    const long = [courseYear(2025, round(["LP1", "LP2"], "Long", shared), round(["LP1"], "Short", shared))];
    expect(examinersOnDate(long, "2025-10-28")).toEqual(["Short"]);
    expect(examinersOnDate(long, "2026-01-13")).toEqual(["Long"]);
  });

  it("does not take a round outside the study periods to end with an exam", () => {
    const outside = [courseYear(2025, round(["LP3"], "Third", shared), round(["Other"], "Outside", shared))];
    expect(examinersOnDate(outside, "2026-06-01")).toEqual(["Third", "Outside"]);
  });
});

/** The first and the last days that Chalmers had the exams of each study period on, over all years. */
describe("the days between study periods", () => {
  it.each([
    ["LP1", "2022-10-21", "2024-11-02"],
    ["LP2", "2022-01-03", "2025-01-18"],
    ["LP3", "2024-03-09", "2025-03-22"],
    ["LP4", "2024-05-25", "2025-06-13"],
  ] as const)("count the exams from the first to the last day as the exams of %s", (period, first, last) => {
    for (const day of [first, last]) {
      const start = Number(day.slice(0, 4)) - (period === "LP1" ? 0 : 1);
      const periods = (["LP1", "LP2", "LP3", "LP4"] as const).filter((p) => p <= period);
      const listing = courseYear(start, ...periods.map((p) => round([p], p, [day])));
      expect(examinersOnDate([listing], day)).toEqual([period]);
    }
  });

  it.each([
    ["LP2", "2024-11-02"],
    ["LP3", "2025-01-18"],
    ["LP4", "2025-03-22"],
    ["Summer", "2025-06-13"],
  ] as const)("do not start %s before the last exam of the study period before it", (period, day) => {
    const years = [courseYear(2023, round([period], "Old")), courseYear(2024, round([period], "New", [day]))];
    expect(examinersOnDate(years, day)).toEqual(["Old"]);
  });

  it.each([
    ["LP1", "2024-10-06"],
    ["LP2", "2024-11-28"],
    ["LP3", "2025-02-10"],
    ["LP4", "2025-03-31"],
    ["Summer", "2025-08-14"],
  ] as const)("start %s before the first exam after them", (period, day) => {
    const years = [courseYear(2023, round([period], "Old")), courseYear(2024, round([period], "New", [day]))];
    expect(examinersOnDate(years, day)).toEqual(["New"]);
  });
});

describe("examinersOfRound", () => {
  const years = [courseYear(2024, round(["LP1"], "Ada"), round(["LP2", "LP3"], "Grace"), round(["LP2", "LP3"], "Alan"))];

  it("names the examiners of the rounds in the survey's study periods", () => {
    expect(examinersOfRound(years, { academicYear: 2024, periods: "LP1" })).toEqual(["Ada"]);
    expect(examinersOfRound(years, { academicYear: 2024, periods: "LP2-LP3" })).toEqual(["Grace", "Alan"]);
  });

  it("has nobody when no round matches and the rounds had different examiners, or the year has none", () => {
    expect(examinersOfRound(years, { academicYear: 2024, periods: "LP4" })).toEqual([]);
    expect(examinersOfRound(years, { academicYear: 2024, periods: null })).toEqual([]);
    expect(examinersOfRound(years, { academicYear: 2023, periods: "LP1" })).toEqual([]);
  });

  it("names the examiner that every round of the year had when no round matches", () => {
    const same = [courseYear(2024, round(["LP1"], "Ada"), round(["LP3"], "Ada"))];
    expect(examinersOfRound(same, { academicYear: 2024, periods: "LP1-LP2" })).toEqual(["Ada"]);
  });

  it.each([
    // An exam week follows the teaching, and a new examiner then has not examined the course.
    [["LP1"], "2024-10-20", "2024-10-22"],
    [["LP2"], "2024-12-15", "2025-01-03"],
    [["LP3"], "2025-03-01", "2025-03-17"],
    [["LP4"], "2025-05-20", "2025-05-27"],
    [["LP1", "LP2"], "2024-12-15", "2025-01-08"],
  ] satisfies [ExaminedRound["periods"], string, string][])("names who examined %s when its teaching ended", (periods, during, after) => {
    const examiners = [{ names: ["Planned"] }, { from: during, names: ["Taught"] }, { from: after, names: ["Later"] }];
    const changed = [courseYear(2024, round(periods, examiners))];
    expect(examinersOfRound(changed, { academicYear: 2024, periods: periods.join("-") })).toEqual(["Taught"]);
  });
});
