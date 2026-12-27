import { describe, expect, it } from "vitest";
import type { Part } from "./course-stats.ts";
import { directPaperUrl, gradesOfPaper, papersByCourse, papersOf as papersOfSources, papersOfPart, type ExamPaper } from "./exam-papers.ts";

const paper = (date: string | null, overrides: Partial<ExamPaper> = {}): ExamPaper => ({
  date,
  kind: "exam",
  paper: "https://a.example/exam.pdf",
  solution: null,
  ...overrides,
});

/** The papers of a course, all from one source unless they say another. */
const papersOf = (papers: readonly (ExamPaper & { source?: string })[], parts: readonly Part[]) =>
  papersOfSources(
    papers.map((one) => ({ source: "a", ...one })),
    parts,
  );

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

  it("rewrites viewer links to direct file addresses", () => {
    const canvas = "https://canvas.chalmers.se/courses/40888/files/5064621";
    const dropbox = "https://www.dropbox.com/s/abc/sol.pdf?dl=0";
    expect(papersOf([paper("2026-10-20", { paper: canvas, solution: dropbox })], [])).toEqual([
      paper("2026-10-20", {
        paper: `${canvas}/download?download_frd=1`,
        solution: "https://www.dropbox.com/s/abc/sol.pdf?raw=1",
      }),
    ]);
  });
});

const mock = (variant: string | undefined, date: string | null, overrides: Partial<ExamPaper> = {}) =>
  paper(date, { kind: "mock-exam", variant, paper: `https://a.example/${variant}-${date}.pdf`, ...overrides });

const datesOf = (...papers: (ExamPaper & { source?: string })[]) => papersOf(papers, []).map((p) => p.date);

describe("papersOf with mocks", () => {
  it("lists them after the exams, by kind, year and number", () => {
    const papers = [
      mock("10", null),
      mock("2", null),
      mock("1A", null, { kind: "mock-quiz" }),
      mock("2", "2024"),
      mock("1", "2024"),
      mock("1", "2026-04-27"),
      mock("1", "2026-05-18"),
      paper("2019-01-15"),
    ];
    expect(papersOf(papers, []).map((p) => [p.kind, p.date, p.variant])).toEqual([
      ["exam", "2019-01-15", undefined],
      ["mock-exam", "2026-05-18", "1"],
      ["mock-exam", "2026-04-27", "1"],
      ["mock-exam", "2024", "1"],
      ["mock-exam", "2024", "2"],
      ["mock-exam", null, "2"],
      ["mock-exam", null, "10"],
      ["mock-quiz", null, "1A"],
    ]);
  });

  it("takes the first source with both the paper and solutions, and never joins two", () => {
    const solution = "https://b.example/sol.pdf";
    const onlyPaper = mock("1", null);
    const onlySolution = mock("1", null, { paper: null, solution });
    const complete = mock("1", null, { paper: "https://b.example/1.pdf", solution });
    const locked: ExamPaper = { ...complete, needsLogin: ["paper"] };
    expect(papersOf([onlyPaper, { ...onlySolution, source: "b" }], [])).toEqual([onlyPaper]);
    const sourced = [onlyPaper, { ...locked, source: "b" }, { ...complete, source: "c" }];
    expect(papersOf(sourced, [])).toEqual([complete]);
  });

  it("keeps every mock when a source has several with the same number", () => {
    const [first, second] = ["https://a.example/1.pdf", "https://a.example/2.pdf"].map((url) => mock("1", null, { paper: url }));
    expect(papersOf([first!, second!], [])).toEqual([first, second]);
  });

  it("leaves out a numbered mock without a year when one other source has the only one with a year", () => {
    // ftek.se and Canvas have the same mocks of MVE162.
    const undated = { ...mock("2", null), source: "canvas" };
    const dated = { ...mock("2", "2026"), source: "ftek" };
    expect(datesOf(undated, dated)).toEqual(["2026"]);
    expect(datesOf(undated, { ...dated, source: "canvas" })).toEqual(["2026", null]);
    expect(datesOf(undated, dated, mock("2", "2025"))).toEqual(["2026", "2025", null]);
    expect(datesOf(undated, { ...dated, kind: "mock-quiz" })).toEqual([null, "2026"]);
    expect(datesOf({ ...undated, variant: undefined }, { ...dated, variant: undefined })).toEqual(["2026", null]);
  });

  it("keeps their years away from the days of the exams", () => {
    const parts = [part("Tentamen", "2012-01-09", 7)];
    const early = paper("2009-01-12", { otherDate: "2012-01-09", paper: "https://a.example/090112.pdf" });
    expect(papersOf([early, mock("1", "2008")], parts)[0]!.date).toBe("2012-01-09");
  });

  it("leaves out a real exam that a page gives as an example", () => {
    const real = paper("2019-01-15");
    expect(papersOf([real, mock(undefined, "2019", { paper: real.paper })], [])).toEqual([real]);
  });
});

describe("directPaperUrl", () => {
  it("points Canvas file links at their direct download address", () => {
    expect(directPaperUrl("https://canvas.chalmers.se/courses/40888/files/5064621")).toBe(
      "https://canvas.chalmers.se/courses/40888/files/5064621/download?download_frd=1",
    );
    expect(directPaperUrl("https://canvas.gu.se/courses/69258/files/7028846")).toBe(
      "https://canvas.gu.se/courses/69258/files/7028846/download?download_frd=1",
    );
  });

  it("points Dropbox PDF links at raw inline files and keeps Word documents in the viewer", () => {
    expect(directPaperUrl("https://www.dropbox.com/s/abc123/tenta.pdf?dl=0")).toBe("https://www.dropbox.com/s/abc123/tenta.pdf?raw=1");
    expect(directPaperUrl("https://www.dropbox.com/scl/fo/a/b/exam.pdf?rlkey=k&dl=0")).toBe(
      "https://www.dropbox.com/scl/fo/a/b/exam.pdf?rlkey=k&raw=1",
    );
    const docx = "https://www.dropbox.com/scl/fo/a/b/sol.docx?rlkey=k&dl=0";
    expect(directPaperUrl(docx)).toBe(docx);
  });

  it("points GitHub PDF links at the raw file and keeps rendered text files on blob", () => {
    expect(directPaperUrl("https://github.com/skipgu/past-exams/blob/HEAD/exams/DAT246/Exam.pdf")).toBe(
      "https://github.com/skipgu/past-exams/raw/HEAD/exams/DAT246/Exam.pdf",
    );
    const md = "https://github.com/Micket/pycourse/blob/HEAD/previous_exams/exam_2024-08/exam_2024-08.md";
    expect(directPaperUrl(md)).toBe(md);
  });

  it("leaves already-direct links and Google Drive links untouched", () => {
    const direct = "https://ftek.se/wp-content/uploads/vbl-documents/tma970/Tentor/exam.pdf";
    const drive = "https://drive.google.com/file/d/1iGExxhQccSJEerrUEVZfDTJrXo9NuAGZ/view";
    expect(directPaperUrl(direct)).toBe(direct);
    expect(directPaperUrl(drive)).toBe(drive);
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
