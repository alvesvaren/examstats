import { describe, expect, it } from "vitest";
import type { Part } from "./course-stats.ts";
import { gradesOfPaper, hostsOf, papersByCourse, papersOf, papersOfPart, type ExamPaper } from "./exam-papers.ts";
import { grades } from "./test-fixtures.ts";

const paper = (date: string | null, overrides: Partial<ExamPaper> = {}): ExamPaper => ({
  date,
  kind: "exam",
  paper: "https://a.example/exam.pdf",
  solution: null,
  ...overrides,
});
const part = (type: string, date: string, U: number): Part => ({ type, code: type, sittings: [{ date, grades: grades({ U, "3": 1 }) }] });
const course = (...days: [date: string, students: number][]) => days.map(([date, students]) => part("Tentamen", date, students));
const nth = (year: string, number: number, isStudyYear: boolean, parts: readonly Part[]) =>
  papersOf([paper(year, { variant: String(number), sitting: { number, isStudyYear } })], parts).map((p) => p.date);
const datesWithExamsOn = (...days: string[]) =>
  papersOf(
    [paper("2027-03-25", { otherDate: "2025-03-27" })],
    ["2015-01-15", ...days].map((day) => part("Tentamen", day, 7)),
  ).map((p) => p.date);

describe("papersByCourse", () => {
  const shared = [{ date: "2020-01-08", codes: ["AAA111", "BBB222"] }];
  const datesOf = (papers: readonly ExamPaper[]) =>
    papersByCourse(
      papers.map((p, i) => ({ ...p, code: i === 0 ? "AAA111" : "BBB222", source: "a" })),
      shared,
    )
      .get("BBB222")
      ?.map((p) => p.date);

  it("shares exams, resolves unique shared months, drops vaguer own links, and keeps ambiguous months", () => {
    expect(datesOf([paper("2020-01-08")])).toEqual(["2020-01-08"]);
    expect(datesOf([paper("2020-01")])).toEqual(["2020-01-08"]);
    expect(datesOf([paper("2020-01-08"), paper("2020")])).toEqual(["2020-01-08"]);
    const two = [...shared, { date: "2020-01-20", codes: ["AAA111", "BBB222"] }];
    expect(papersByCourse([{ ...paper("2020-01"), code: "AAA111", source: "a" }], two).get("AAA111")?.[0]?.date).toBe("2020-01");
  });
});

describe("papersOf", () => {
  it("orders newest first with undated last, keeping quizzes, variants, and same-site monthly papers apart", () => {
    const dated = [null, "2012", "2019-01-15", "2012-03"].map((date, i) => paper(date, { paper: `https://a.example/${i}.pdf` }));
    expect(papersOf(dated, []).map((p) => p.date)).toEqual(["2019-01-15", "2012-03", "2012", null]);
    expect(papersOf([paper("2019-01-15"), paper("2019-01-15", { kind: "quiz" })], [])).toHaveLength(2);
    expect(papersOf([paper("2012-03"), paper("2012-03", { paper: "https://a.example/other.pdf" })], [])).toHaveLength(2);
    expect(papersOf([paper("2019-01-15", { variant: "FM" }), paper("2019-01-15", { variant: "EM" })], [])).toHaveLength(2);
  });

  it("prefers complete open sources, then fills each open link before falling back to login-gated links", () => {
    const [exam, solution] = ["https://a.example/exam.pdf", "https://b.example/solution.pdf"];
    const onlyExam = paper("2019-01-15", { paper: exam });
    const onlySolution = paper("2019-01-15", { paper: null, solution });
    const full = paper("2019-01-15", { paper: "https://c.example/exam.pdf", solution: "https://c.example/exam.pdf" });
    expect(papersOf([onlyExam, onlySolution], [])).toEqual([paper("2019-01-15", { paper: exam, solution })]);
    expect(papersOf([onlyExam, onlySolution, full], [])).toEqual([full]);
    expect(papersOf([onlyExam, paper("2019-01-15", { paper: "https://b.example/exam.pdf" })], [])).toEqual([onlyExam]);

    const locked = paper("2019-01-15", { solution: "https://a.example/solution.pdf", needsLogin: ["paper", "solution"] });
    const open = paper("2019-01-15", { paper: "https://b.example/exam.pdf" });
    expect(papersOf([locked, open], [])).toEqual([
      paper("2019-01-15", { paper: open.paper, solution: locked.solution, needsLogin: ["solution"] }),
    ]);
    expect(papersOf([locked], [])).toEqual([locked]);
  });

  it("resolves month-only papers against results or other sources unless the month had multiple exams", () => {
    const parts = [part("Tentamen", "2019-01-15", 7), part("Tentamen", "2019-08-20", 7), part("Laboration", "2019-01-20", 1)];
    expect(papersOf([paper("2019-01")], parts).map((p) => p.date)).toEqual(["2019-01-15"]);
    expect(papersOf([paper("2019-01")], [...parts, part("Tentamen", "2019-01-16", 7)]).map((p) => p.date)).toEqual(["2019-01"]);
    expect(papersOf([paper("2019-01"), paper("2019-01-15")], parts)).toHaveLength(1);

    const other = { paper: "https://b.example/exam.pdf" };
    expect(papersOf([paper("2019-01"), paper("2019-01-15", other)], []).map((p) => p.date)).toEqual(["2019-01-15"]);
    expect(papersOf([paper("2019-01"), paper("2019-01-15", other), paper("2019-01-20")], [])).toHaveLength(3);
    expect(papersOf([paper("2017-08"), paper("2017-08", other)], [])).toHaveLength(1);
    expect(
      papersOf(
        [paper("2017-08"), paper("2017-08", other)],
        ["2017-08-15", "2017-08-29"].map((d) => part("Tentamen", d, 7)),
      ),
    ).toHaveLength(2);
    expect(papersOf([paper("2017"), paper("2017", other)], [])).toHaveLength(2);
  });

  describe("sitting numbers", () => {
    const autumn = course(
      ["2022-10-28", 70],
      ["2023-01-04", 23],
      ["2023-08-24", 10],
      ["2023-10-27", 77],
      ["2024-01-04", 13],
      ["2024-08-29", 11],
    );
    const winter = course(["2022-01-14", 142], ["2022-04-12", 37], ["2022-08-18", 17], ["2023-01-13", 153], ["2023-04-04", 18]);

    it("maps sittings to exam days, falls back to year when days are missing/skipped, preserves parts, and drops guesses", () => {
      expect([1, 2, 3].map((n) => nth("2023", n, false, autumn)[0])).toEqual(["2023-10-27", "2024-01-04", "2024-08-29"]);
      expect([1, 2, 3].map((n) => nth("2021", n, true, winter)[0])).toEqual(["2022-01-14", "2022-04-12", "2022-08-18"]);
      expect(nth("2022", 3, true, winter)).toEqual(["2023"]);
      expect(nth("2025", 2, false, autumn)).toEqual(["2026"]);
      const lacking = [...autumn, ...course(["2021-10-29", 71], ["2022-01-05", 20], ["2024-11-01", 75], ["2025-08-21", 12])];
      expect([nth("2024", 1, false, lacking), nth("2024", 2, false, lacking)]).toEqual([["2024-11-01"], ["2025"]]);
      const parts = ["1 A", "1 B"].map((variant) => paper("2023", { variant, sitting: { number: 1, isStudyYear: false } }));
      expect(papersOf(parts, autumn).map((p) => [p.date, p.variant])).toEqual([
        ["2023-10-27", "A"],
        ["2023-10-27", "B"],
      ]);
      expect(nth("2022", 1, false, winter)).toEqual([]);
      expect(nth("2022", 2, true, course(["2022-06-03", 31], ["2023-06-02", 38]))).toEqual([]);
      expect(nth("2022", 1, true, [])).toEqual([]);
    });
  });

  it("settles ambiguous six-digit dates only when results confirm the alternate date and own date is unconfirmed", () => {
    expect(datesWithExamsOn("2025-03-27")).toEqual(["2025-03-27"]);
    expect(datesWithExamsOn("2025-03-27", "2027-03-25")).toEqual(["2027-03-25"]);
    expect(datesWithExamsOn("2024-01-15")).toEqual(["2027-03-25"]);
    expect(papersOf([paper("2007-10-22")], [part("Tentamen", "2022-10-07", 7)])[0]!.date).toBe("2007-10-22");

    const recent = ["2024-08-26", "2026-06-03"].map((day) => part("Tentamen", day, 7));
    expect(papersOf([paper("2026-08-24", { otherDate: "2024-08-26" })], recent)[0]!.date).toBe("2026-08-24");
    expect(papersOf([paper("2028-08-24", { otherDate: "2024-08-26" })], recent)[0]!.date).toBe("2024-08-26");

    const early = paper("2009-01-12", { otherDate: "2012-01-09" });
    const parts2012 = [part("Tentamen", "2012-01-09", 7)];
    expect(papersOf([early], parts2012)[0]!.date).toBe("2012-01-09");
    expect(papersOf([early, paper("2008-03-14")], parts2012).map((p) => p.date)).toEqual(["2009-01-12", "2008-03-14"]);
    const alone = { ...early, paper: null, solution: "https://a.example/solution.pdf" };
    expect(papersOf([alone, paper("2008-03-14")], parts2012).map((p) => p.date)).toEqual(["2012-01-09", "2008-03-14"]);
    const both = [paper("2021-08-23", { otherDate: "2023-08-21" }), paper("2021-08-23", { paper: "https://b.example/exam.pdf" })];
    expect(
      papersOf(
        both,
        ["2020-01-15", "2023-08-21"].map((d) => part("Tentamen", d, 7)),
      ).map((p) => p.date),
    ).toEqual(["2021-08-23"]);
  });
});

describe("gradesOfPaper, papersOfPart & hostsOf", () => {
  it("matches exam grades/papers only for exam parts and deduplicates host names without www", () => {
    const parts = [part("Tentamen", "2019-01-15", 7), part("Laboration", "2019-01-15", 1), part("Laboration", "2020-01-15", 2)];
    const exam = paper("2019-01-15");
    const quiz = paper("2019-01-15", { kind: "quiz" });
    expect(gradesOfPaper(exam, parts)).toEqual(grades({ U: 7, "3": 1 }));
    expect(gradesOfPaper(paper("2020-01-15"), parts)).toBeNull();
    expect(gradesOfPaper(quiz, parts)).toBeNull();
    expect(papersOfPart([exam, quiz], parts[0]!)).toEqual([exam]);
    expect(papersOfPart([exam, quiz], parts[1]!)).toEqual([]);
    const urls = ["https://a.example/1.pdf", "https://www.b.example/2.pdf", "https://a.example/3.pdf"];
    expect(hostsOf(urls.map((url) => paper(null, { paper: url })))).toEqual(["a.example", "b.example"]);
  });
});
