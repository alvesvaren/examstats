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

  it("names who examined the round when its teaching ended", () => {
    const examiners = [{ names: ["Planned"] }, { from: "2024-11-14", names: ["Taught"] }, { from: "2025-03-17", names: ["Later"] }];
    expect(examinersOfRound([courseYear(2024, round(["LP2"], examiners))], { academicYear: 2024, periods: "LP2" })).toEqual(["Taught"]);
  });
});
