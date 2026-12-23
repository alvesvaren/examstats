import { describe, expect, it } from "vitest";
import type { Part } from "./course-stats.ts";
import { gradesOfPaper, hostsOf, papersByCourse, papersOf, papersOfPart, type ExamPaper } from "./exam-papers.ts";

const paper = (date: string | null, overrides: Partial<ExamPaper> = {}): ExamPaper => ({
  date,
  kind: "exam",
  paper: "https://a.example/exam.pdf",
  solution: null,
  ...overrides,
});

const grades = (U: number) => ({ U, "3": 1, "4": 0, "5": 0, G: 0, VG: 0, TG: 0 });
const part = (type: string, date: string, U: number): Part => ({ type, code: type, sittings: [{ date, grades: grades(U) }] });

/** The parts of a course with an exam on each day. */
const course = (...days: [date: string, students: number][]) => days.map(([date, students]) => part("Tentamen", date, students));

/** The dates of a paper that only says it is exam `number` of `year`. */
const nth = (year: string, number: number, isStudyYear: boolean, parts: readonly Part[]) =>
  papersOf([paper(year, { variant: String(number), sitting: { number, isStudyYear } })], parts).map((p) => p.date);

/** The dates of a paper called "270325" in a course with exams on `days`. */
const datesWithExamsOn = (...days: string[]) => {
  const parts = ["2015-01-15", ...days].map((day) => part("Tentamen", day, 7));
  return papersOf([paper("2027-03-25", { otherDate: "2025-03-27" })], parts).map((p) => p.date);
};

describe("papersByCourse", () => {
  const shared = [{ date: "2020-01-08", codes: ["AAA111", "BBB222"] }];
  const datesOf = (papers: readonly ExamPaper[]) =>
    papersByCourse(
      papers.map((p, i) => ({ ...p, code: i === 0 ? "AAA111" : "BBB222", source: "a" })),
      shared,
    )
      .get("BBB222")
      ?.map((p) => p.date);

  it("gives a shared exam to every course, and its day to a paper with only the month", () => {
    expect(datesOf([paper("2020-01-08")])).toEqual(["2020-01-08"]);
    expect(datesOf([paper("2020-01")])).toEqual(["2020-01-08"]);
  });

  it("keeps only the month when it has two shared exams", () => {
    const two = [...shared, { date: "2020-01-20", codes: ["AAA111", "BBB222"] }];
    const papers = [{ ...paper("2020-01"), code: "AAA111", source: "a" }];
    expect(papersByCourse(papers, two).get("AAA111")?.[0]?.date).toBe("2020-01");
  });

  it("drops the course's own link to a shared exam when that knows less of the date", () => {
    expect(datesOf([paper("2020-01-08"), paper("2020")])).toEqual(["2020-01-08"]);
  });
});

describe("papersOf", () => {
  it("puts the newest first and those without a date last, whatever they know of the date", () => {
    const papers = [null, "2012", "2019-01-15", "2012-03"].map((date, i) => paper(date, { paper: `https://a.example/${i}.pdf` }));
    expect(papersOf(papers, []).map((p) => p.date)).toEqual(["2019-01-15", "2012-03", "2012", null]);
  });

  it("keeps an exam and a quiz of the same day, and every paper of a month, which can have several exams", () => {
    const sameDay = [paper("2019-01-15"), paper("2019-01-15", { kind: "quiz" })];
    const sameMonth = [paper("2012-03"), paper("2012-03", { paper: "https://a.example/other.pdf" })];
    expect(papersOf(sameDay, [])).toHaveLength(2);
    expect(papersOf(sameMonth, [])).toHaveLength(2);
  });

  it("takes the source with both the exam and solutions, or else each from the first source that has it", () => {
    const [exam, solution] = ["https://a.example/exam.pdf", "https://b.example/solution.pdf"];
    const onlyExam = paper("2019-01-15", { paper: exam });
    const onlySolution = paper("2019-01-15", { paper: null, solution });
    const full = paper("2019-01-15", { paper: "https://c.example/exam.pdf", solution: "https://c.example/exam.pdf" });
    expect(papersOf([onlyExam, onlySolution], [])).toEqual([paper("2019-01-15", { paper: exam, solution })]);
    expect(papersOf([onlyExam, onlySolution, full], [])).toEqual([full]);
  });

  it("prefers an open link to one that needs a login", () => {
    const locked = paper("2019-01-15", { solution: "https://a.example/solution.pdf", needsLogin: ["paper", "solution"] });
    const open = paper("2019-01-15", { paper: "https://b.example/exam.pdf" });
    expect(papersOf([locked, open], [])).toEqual([
      paper("2019-01-15", { paper: open.paper, solution: locked.solution, needsLogin: ["solution"] }),
    ]);
    expect(papersOf([locked], [])).toEqual([locked]);
  });

  it("finds the day of an exam that has only a month, unless the month had several exams", () => {
    const parts = [part("Tentamen", "2019-01-15", 7), part("Tentamen", "2019-08-20", 7), part("Laboration", "2019-01-20", 1)];
    const dates = (all: readonly Part[]) => papersOf([paper("2019-01")], all).map((p) => p.date);
    expect(dates(parts)).toEqual(["2019-01-15"]);
    expect(dates([...parts, part("Tentamen", "2019-01-16", 7)])).toEqual(["2019-01"]);
    expect(papersOf([paper("2019-01"), paper("2019-01-15")], parts)).toHaveLength(1);
  });

  describe("with only the number of an exam in its year", () => {
    const autumn = course(
      ["2022-10-28", 70],
      ["2023-01-04", 23],
      ["2023-08-24", 10],
      ["2023-10-27", 77],
      ["2024-01-04", 13],
      ["2024-08-29", 11],
    );
    const winter = course(["2022-01-14", 142], ["2022-04-12", 37], ["2022-08-18", 17], ["2023-01-13", 153], ["2023-04-04", 18]);

    it("finds its day, counted from the regular exam", () => {
      expect([1, 2, 3].map((number) => nth("2023", number, false, autumn)[0])).toEqual(["2023-10-27", "2024-01-04", "2024-08-29"]);
      expect([1, 2, 3].map((number) => nth("2021", number, true, winter)[0])).toEqual(["2022-01-14", "2022-04-12", "2022-08-18"]);
    });

    it("gives only the year when the results lack the day", () => {
      expect(nth("2022", 3, true, winter)).toEqual(["2023"]);
      expect(nth("2025", 2, false, autumn)).toEqual(["2026"]);
    });

    it("gives only the year when the results seem to lack the first re-exam", () => {
      const lacking = [...autumn, ...course(["2021-10-29", 71], ["2022-01-05", 20], ["2024-11-01", 75], ["2025-08-21", 12])];
      expect(nth("2024", 1, false, lacking)).toEqual(["2024-11-01"]);
      expect(nth("2024", 2, false, lacking)).toEqual(["2025"]);
    });

    it("keeps the parts of an exam apart on its day", () => {
      const parts = ["1 A", "1 B"].map((variant) => paper("2023", { variant, sitting: { number: 1, isStudyYear: false } }));
      expect(papersOf(parts, autumn).map((p) => [p.date, p.variant])).toEqual([
        ["2023-10-27", "A"],
        ["2023-10-27", "B"],
      ]);
    });

    it("leaves out an exam whose year would be a guess", () => {
      expect(nth("2022", 1, false, winter)).toEqual([]);
      expect(nth("2022", 2, true, course(["2022-06-03", 31], ["2023-06-02", 38]))).toEqual([]);
      expect(nth("2022", 1, true, [])).toEqual([]);
    });
  });

  it("does not move the day of an exam that the results do not have yet", () => {
    const parts = ["2024-08-26", "2026-06-03"].map((day) => part("Tentamen", day, 7));
    expect(papersOf([paper("2026-08-24", { otherDate: "2024-08-26" })], parts)[0]!.date).toBe("2026-08-24");
    expect(papersOf([paper("2028-08-24", { otherDate: "2024-08-26" })], parts)[0]!.date).toBe("2024-08-26");
  });

  it("does not move a day from before the results when other papers are as old, or that another paper has", () => {
    const early = paper("2009-01-12", { otherDate: "2012-01-09" });
    const parts2012 = [part("Tentamen", "2012-01-09", 7)];
    expect(papersOf([early], parts2012)[0]!.date).toBe("2012-01-09");
    expect(papersOf([early, paper("2008-03-14")], parts2012).map((p) => p.date)).toEqual(["2009-01-12", "2008-03-14"]);
    const alone = { ...early, paper: null, solution: "https://a.example/solution.pdf" };
    expect(papersOf([alone, paper("2008-03-14")], parts2012).map((p) => p.date)).toEqual(["2012-01-09", "2008-03-14"]);
    const parts = ["2020-01-15", "2023-08-21"].map((day) => part("Tentamen", day, 7));
    const both = [paper("2021-08-23", { otherDate: "2023-08-21" }), paper("2021-08-23", { paper: "https://b.example/exam.pdf" })];
    expect(papersOf(both, parts).map((p) => p.date)).toEqual(["2021-08-23"]);
  });

  it("takes the only papers that two sites have of a month for the same exam", () => {
    const other = { paper: "https://b.example/exam.pdf" };
    expect(papersOf([paper("2017-08"), paper("2017-08", other)], [])).toHaveLength(1);
    const parts = ["2017-08-15", "2017-08-29"].map((day) => part("Tentamen", day, 7));
    expect(papersOf([paper("2017-08"), paper("2017-08", other)], parts)).toHaveLength(2);
    expect(papersOf([paper("2017"), paper("2017", other)], [])).toHaveLength(2);
  });

  it("keeps the exams of a morning and an afternoon apart", () => {
    expect(papersOf([paper("2019-01-15", { variant: "FM" }), paper("2019-01-15", { variant: "EM" })], [])).toHaveLength(2);
  });

  it("takes a month to mean the only exam that another source has that month", () => {
    const papers = [paper("2019-01"), paper("2019-01-15", { paper: "https://b.example/exam.pdf" })];
    expect(papersOf(papers, []).map((p) => p.date)).toEqual(["2019-01-15"]);
    expect(papersOf([...papers, paper("2019-01-20")], [])).toHaveLength(3);
  });

  it("never moves a day that can only mean one thing", () => {
    expect(papersOf([paper("2007-10-22")], [part("Tentamen", "2022-10-07", 7)])[0]!.date).toBe("2007-10-22");
  });

  it("reads a day the other way around when only that day had an exam", () => {
    expect(datesWithExamsOn("2025-03-27")).toEqual(["2025-03-27"]);
    expect(datesWithExamsOn("2025-03-27", "2027-03-25")).toEqual(["2027-03-25"]);
    expect(datesWithExamsOn("2024-01-15")).toEqual(["2027-03-25"]);
  });

  it("takes the first source when none of them has solutions", () => {
    const first = paper("2019-01-15");
    expect(papersOf([first, paper("2019-01-15", { paper: "https://b.example/exam.pdf" })], [])).toEqual([first]);
  });
});

describe("gradesOfPaper", () => {
  it("finds the exam of the same day, not a lab with results that day", () => {
    const parts = [part("Tentamen", "2019-01-15", 7), part("Laboration", "2019-01-15", 1), part("Laboration", "2020-01-15", 2)];
    expect(gradesOfPaper(paper("2019-01-15"), parts)).toEqual(grades(7));
    expect(gradesOfPaper(paper("2020-01-15"), parts)).toBeNull();
  });

  it("gives a quiz no grades, since the results have none for it", () => {
    expect(gradesOfPaper(paper("2019-01-15", { kind: "quiz" }), [part("Tentamen", "2019-01-15", 7)])).toBeNull();
  });
});

describe("papersOfPart", () => {
  it("gives the exams to an exam, and nothing to a lab", () => {
    const exam = paper("2019-01-15");
    const papers = [exam, paper("2019-01-15", { kind: "quiz" })];
    expect(papersOfPart(papers, part("Tentamen", "2019-01-15", 7))).toEqual([exam]);
    expect(papersOfPart(papers, part("Laboration", "2019-01-15", 1))).toEqual([]);
  });
});

describe("hostsOf", () => {
  it("names each site once, without www", () => {
    const papers = ["https://a.example/1.pdf", "https://www.b.example/2.pdf", "https://a.example/3.pdf"];
    expect(hostsOf(papers.map((url) => paper(null, { paper: url })))).toEqual(["a.example", "b.example"]);
  });
});
