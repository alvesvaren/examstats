import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { SourcedPaper } from "../src/domain/exam-papers.ts";
import { onDayOfCover, underTheirCourse } from "./exam-sources/covers.ts";
import { courseCodesOf, papersOfPage } from "./exam-sources/chalmerstenta.ts";
import * as ftek from "./exam-sources/ftek.ts";
import * as coursePages from "./exam-sources/course-pages.ts";
import {
  readAdvancedPythonPath,
  readAfpPath,
  readAppliedMlPath,
  readDataStructuresPath,
  readDslPath,
  readPltPath,
  readPythonPath,
  readScientificPythonPath,
  readSkipPath,
  readVectorFieldsPath,
} from "./exam-sources/github.ts";
import * as indomet from "./exam-sources/indomet.ts";
import { readMost } from "./map-concurrent.ts";
import { examFilesOf } from "./exam-sources/google-drive.ts";
import type { ExamSource } from "./exam-sources/source.ts";
import { refreshPapers } from "./exams.ts";

const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");

/** The address of a file of TMV181. */
const file = (name: string) => `https://chalmerstenta.se/tenta/TMV181/${name}.pdf`;

const pageWithDate = (date: string) =>
  `<tr><td>Datum</td></tr><tr><td>${date}</td><td>Tenta</td><td><a href="/a.pdf">x</a></td><td>[Saknas]</td></tr>`;

const paper = (source: string, code: string, date = "2019-01-15"): SourcedPaper => ({
  source,
  code,
  date,
  kind: "exam",
  paper: `https://${source}.example/${code}-${date}.pdf`,
  solution: null,
});
const source = (name: string, fetchPapers: ExamSource["fetchPapers"]): ExamSource => ({ name, fetchPapers });

describe("chalmerstenta.se", () => {
  const papers = papersOfPage(fixture("chalmerstenta-course.html"), "TMV181");

  it("reads the course codes from the sitemap, and skips its other pages", () => {
    const sitemap = "<urlset><url><loc>https://x.se/about</loc></url><url>\n<loc>https://x.se/kurs/DAT038</loc></url></urlset>";
    expect(courseCodesOf(sitemap)).toEqual(["DAT038"]);
  });

  it("reads every row of a course page", () => {
    expect(papers).toHaveLength(30);
  });

  it("reads a paper with its solutions in a file of their own, in the same file, or missing", () => {
    const on = (date: string) => papers.find((p) => p.date === date);
    expect(on("2018-01-10")).toEqual({
      code: "TMV181",
      date: "2018-01-10",
      kind: "quiz",
      paper: file("20180110-dugga"),
      solution: file("20180110-dugga-facit"),
    });
    expect(on("2015-08-17")).toMatchObject({ kind: "exam", paper: file("20150817-tenta"), solution: null });
    const combined = papers.find((p) => p.paper?.endsWith("-inkluderat.pdf"))!;
    expect(combined.solution).toBe(combined.paper);
  });

  it("keeps what is known of a date with question marks", () => {
    expect(papers.find((p) => p.paper === file("201904xx-tenta"))).toMatchObject({ date: "2019-04" });
    expect(["2005-??-?2", "????-10-22", "2023-02-30"].map((date) => papersOfPage(pageWithDate(date), "A")[0]!.date)).toEqual([
      "2005",
      null,
      "2023-02",
    ]);
  });

  it("throws on a page or a row that no longer reads as expected", () => {
    expect(() => papersOfPage("<h1>Moved</h1>", "DAT038")).toThrow("DAT038: no table of exams");
    const row = "<tr><td>Datum</td></tr><tr><td>2019-01-15</td><td>Tenta</td><td>Borttagen</td><td>[Saknas]</td></tr>";
    expect(() => papersOfPage(row, "DAT038")).toThrow("DAT038: cannot read the row");
  });
});

const ftekUrl = (path: string) => `https://ftek.se/wp-content/uploads/vbl-documents/abc123/${path}.pdf`;

/** A course page of ftek.se with the files at `paths` below the course. */
const ftekPage = (...paths: string[]) => paths.map((path) => `<li><a href='${ftekUrl(path)}'>x</a></li>`).join("");

describe("ftek.se", () => {
  const papers = ftek.papersOfPage(fixture("ftek-course.html"));
  const folder = "https://ftek.se/wp-content/uploads/vbl-documents/ess117";

  it("reads each course page once from the index, also a second page of a course", () => {
    const links = ["tma970/", "tma970/", "tma373-2/", "kandxxx/"].map((page) => `<a href="https://ftek.se/kurs/${page}">x</a>`);
    expect(ftek.coursePagesOf(links.join(""))).toEqual(["tma970", "tma373-2"]);
  });

  it("reads the exams and quizzes of a course page, and none of its lectures, summaries and exam kits", () => {
    expect(papers.filter((p) => p.kind === "quiz")).toHaveLength(12);
    expect(papers.filter((p) => p.kind === "exam")).toHaveLength(61);
  });

  it("reads the date and whether the file has solutions from its name", () => {
    const both = `${folder}/Tentor/elnat_2026-01-05_TL.pdf`;
    expect(papers.find((p) => p.date === "2026-01-05")).toEqual({
      code: "ESS117",
      date: "2026-01-05",
      kind: "exam",
      paper: both,
      solution: both,
    });
    expect(papers.find((p) => p.date === "2012" && p.kind === "quiz")).toMatchObject({
      paper: `${folder}/Duggor/elnat_2012.pdf`,
      solution: null,
    });
  });

  it("pairs a paper with the solutions of the same day in a file of their own", () => {
    const [exam, ...others] = ftek.papersOfPage(ftekPage("Tentor/a_2019-01-15_T", "Tentor/a_2019-01-15_L", "Tentor/a_2020-01-15_L"));
    expect(others).toEqual([]);
    expect(exam).toMatchObject({ paper: expect.stringContaining("15_T.pdf"), solution: expect.stringContaining("2019-01-15_L.pdf") });
  });

  it("reads other ways to write a date", () => {
    const names = ["a_2011_08_15_TL", "a_2017-10-6_T", "a_2017-10_TL", "a_2013-08-xx_T", "Exam 20190116", "a_2023-06-09 _Tl"];
    expect(ftek.papersOfPage(ftekPage(...names.map((name) => `Tentor/${name}`))).map((p) => p.date)).toEqual([
      "2011-08-15",
      "2017-10-06",
      "2017-10",
      "2013-08",
      "2019-01-16",
      "2023-06-09",
    ]);
  });

  it("reads mock exams, also one that has a day in its name", () => {
    const names = ["vektorOvningstenta_2009-10-01_TL", "momm_2012_exempeltenta_TL", "a_2026_modelltenta1_T", "a_2026_modelltenta1_L"];
    const paths = [...names.map((name) => `Tentor/${name}`), "Duggor/kvant_2021_exempeldugga_TL", "Tentor/a_2009-10-01_T"];
    expect(ftek.papersOfPage(ftekPage(...paths)).map((p) => [p.kind, p.date, p.variant, p.paper, p.solution])).toEqual([
      ["exam", "2009-10-01", undefined, ftekUrl(paths[5]!), null],
      ["mock-exam", "2009", undefined, ftekUrl(paths[0]!), ftekUrl(paths[0]!)],
      ["mock-exam", "2012", undefined, ftekUrl(paths[1]!), ftekUrl(paths[1]!)],
      ["mock-exam", "2026", "1", ftekUrl(paths[2]!), ftekUrl(paths[3]!)],
      ["mock-quiz", "2021", undefined, ftekUrl(paths[4]!), ftekUrl(paths[4]!)],
    ]);
  });

  it("leaves out example exams that do not say so, spans of years and exams of KTH", () => {
    const paths = ["Tentor/a_2022_exempel-3_TL", "Tentor/a_2012-2013_TL", "Tentor/a_-_okand1_TL", "KTH Tentor/a_2012-10-17_T"];
    expect(ftek.papersOfPage(ftekPage(...paths))).toEqual([]);
  });
});

describe("Google Drive folders", () => {
  const PDF = "application/pdf";

  it("takes the course from the nearest folder that names one, and adds the ones in the file's name", () => {
    const items = [
      { id: "1", name: "BOM356_ACE235_Tes_med_lösningsförslag_231026.pdf", type: PDF },
      { id: "2", name: "231026.zip", type: "application/zip" },
    ];
    expect(examFilesOf(items, ["V, year 3", "BOM355 Geoteknik", "Tentor"]).map(({ code, url }) => [code, url])).toEqual([
      ["BOM355", "https://drive.google.com/file/d/1/view"],
      ["BOM356", "https://drive.google.com/file/d/1/view"],
      ["ACE235", "https://drive.google.com/file/d/1/view"],
    ]);
  });
});

const readSkip = (path: string) => readSkipPath(path).map((f) => [f.code, f.date, f.hasPaper, f.hasSolution]);

describe("GitHub archives", () => {
  it("reads exams and official solutions of SKIP for every course that shares them", () => {
    expect(readSkip("exams/DIT392/2023-08-17/Combined-TDA384_DIT392-230817-official.pdf")).toEqual([
      ["TDA384", "2023-08-17", true, true],
      ["DIT392", "2023-08-17", true, true],
    ]);
    expect(readSkip("exams/DIT633/2022-03-99/Exam-DIT632-220399.pdf")).toEqual([["DIT632", "2022-03", true, false]]);
    expect(readSkip("exams/DIT008/2024-10-28/Answer-DIT008-241028-official.pdf")).toEqual([["DIT008", "2024-10-28", false, true]]);
  });

  it("leaves out what students handed in", () => {
    expect(readSkip("exams/DAT050/2023-08-23/Answer-DAT050-230823-DAT050_0014_OPU.pdf")).toEqual([]);
    expect(readSkip("exams/DAT246/2024-10-28/Combined-DAT246-241028-DAT246_0037_JBJ.pdf")).toEqual([]);
  });

  it("reads the data structures archive for the courses that share its exams, without those of DIT961", () => {
    const files = ["2026-10-28/Exam 2026-10-28.pdf", "2022-06-04/others-solution.pdf"].map((path) => readDataStructuresPath(path)[0]);
    expect(files).toEqual([
      { code: "DAT038", date: "2026-10-28", kind: "exam", hasPaper: true, hasSolution: false },
      { code: "DAT038", date: "2022-06-04", kind: "exam", hasPaper: false, hasSolution: true },
    ]);
    const campuses = ["2022-03-15/exam-johanneberg.pdf", "2022-03-15/exam-lindholmen.pdf"].flatMap((path) => readDataStructuresPath(path));
    expect(new Set(campuses.map(({ variant }) => variant))).toEqual(new Set(["Johanneberg", "Lindholmen"]));
    const others = ["2022-01-13/DIT961/exam.pdf", "2023-01-12/cover-page.pdf", "old exams/DAT036/2001-12/exam.pdf"];
    expect(others.flatMap(readDataStructuresPath)).toEqual([]);
  });
});

const readPython = (path: string) => readPythonPath(path).map(({ code, date, hasSolution }) => [code, date, hasSolution]);

describe("Python archives", () => {
  it("takes the course from the name of the file or the folder", () => {
    expect(readPython("unsolved/exam-june-2021-tin214.pdf")).toEqual([["TIN214", "2021-06", false]]);
    expect(readPython("unsolved/python-omtenta-201010.pdf")).toEqual([["DAT455", "2020-10-10", false]]);
    expect(readPython("2303/facit.org")).toEqual([["DAT445", "2023-03", true]]);
    expect(["2310/python_exam_2310.pdf", "2303/q1.py"].flatMap(readPython)).toEqual([]);
  });

  it("reads the exams in advanced Python for each code of the course, without extras", () => {
    const solution = readAdvancedPythonPath("exams/solutions_2026_08.py");
    expect(solution.map(({ code, hasSolution }) => [code, hasSolution])).toEqual([
      ["DAT515", true],
      ["DAT516", true],
      ["DAT690", true],
    ]);
    expect(readAdvancedPythonPath("exams/exam_2026_04 Q4 API.pdf")).toEqual([]);
  });

  it("reads the demo exams in advanced Python as mocks", () => {
    expect(readAdvancedPythonPath("exams/demo_exam_HT26_2.md")[0]).toMatchObject({ kind: "mock-exam", date: "2026", variant: "2" });
  });
});

const readAll = (readPath: typeof readDslPath, ...paths: string[]) => paths.flatMap(readPath).map((f) => [f.code, f.date, f.hasSolution]);

describe("practice exams on GitHub", () => {
  it("are mocks of their year", () => {
    const skipMock = readSkipPath("exams/DIT636/2023-03-99/Combined-DIT636_DAT560-230399-practice.pdf");
    expect(skipMock.map((f) => [f.code, f.kind, f.date, f.hasPaper, f.hasSolution])).toEqual([
      ["DIT636", "mock-exam", "2023", true, true],
      ["DAT560", "mock-exam", "2023", true, true],
    ]);
    const files = ["Exam-2016-Practice.pdf", "PracticeExam.lhs", "PracticeExam.pdf"].flatMap((f) => readDslPath(`Exam/2016-Practice/${f}`));
    expect(files.map((f) => [f.code, f.kind, f.date, f.hasSolution])).toEqual([["DAT326", "mock-exam", "2016", false]]);
  });
});

describe("archives of one course", () => {
  it("reads the month in the names of the exams and their solutions, and nothing else in the repository", () => {
    expect(
      readAll(
        readScientificPythonPath,
        "previous_exams/exam_2024-08/exam_2024-08.md",
        "previous_exams/exam_2024-08/question1.py",
        "previous_exams/problems_not_used_yet/q2_solar_surface/solar_surface.py",
      ),
    ).toEqual([["DAT171", "2024-08", false]]);
    expect(readAll(readDslPath, "Exam/2024-03/Solution_2024-03.pdf", "Exam/2023-08/Exam_2023_08.pdf", "Exam/2023-08/P1.pdf")).toEqual([
      ["DAT326", "2024-03", true],
      ["DAT326", "2023-08", false],
    ]);
    expect(readAll(readAfpPath, "lout/assets/exams/2026-03-solved.pdf", "lout/assets/exams/2014-08/2014-08.pdf")).toEqual([
      ["TDA342", "2026-03", true],
      ["TDA342", "2014-08", false],
    ]);
  });

  it("reads which exam of the year it is as its month", () => {
    expect(readAll(readPltPath, "exams/solutions-plt-2022-3.pdf")).toEqual([
      ["DAT151", "2022-08", true],
      ["DAT150", "2022-08", true],
    ]);
  });

  it("takes the course from the file name", () => {
    const folder = "DAT341_Applied_machine_learning/Exam";
    expect(
      readAll(
        readAppliedMlPath,
        `${folder}/DIT867_DAT341_2023_mar.pdf`,
        `${folder}/DAT341_Take-home exam.pdf`,
        `${folder}/DIT866_DAT340_2019_mar.pdf`,
      ),
    ).toEqual([
      ["DIT867", "2023-03", false],
      ["DAT341", "2023-03", false],
    ]);
    expect(readAll(readVectorFieldsPath, "doc/static/2019/pub/download/tentamina/ffm232-150817_losn.pdf")).toEqual([
      ["FFM232", "2015-08-17", true],
    ]);
    expect(readAll(readVectorFieldsPath, "doc/pub/download/tentamina/tent2208variant1_losn.pdf")).toEqual([["FFM234", "2022-08", true]]);
  });
});

describe("indomet.github.io", () => {
  const page = "https://indomet.github.io/exam-archive/courses/chalmers-university-of-technology-university-of-gothenburg-dat360-dit345/";

  it("reads the course pages of Chalmers from the sitemap", () => {
    const others = page.replace("chalmers-university-of-technology-", "");
    expect(indomet.coursePagesOf(`<loc>${page}</loc><loc>${page}</loc><loc>${others}</loc>`)).toEqual([page]);
  });

  it("reads the files of a course page for each code of the course", () => {
    const pdf = "https://indomet.github.io/exam-archive/exams/pdf/gu/dit345/2022-01-05-exam-with-solutions.pdf";
    const exam = { date: "2022-01-05", kind: "exam", hasPaper: true, hasSolution: true, url: pdf };
    expect(indomet.examFilesOf(`<a href="${page}">x</a><a class="pdf" href="${pdf}" rel="nofollow">PDF</a>`, page)).toMatchObject([
      { ...exam, code: "DAT360" },
      { ...exam, code: "DIT345" },
    ]);
  });
});

describe("quizzes at indomet.github.io", () => {
  it("takes the solutions of a day with only a quiz as the quiz's", () => {
    const names = ["2013-02-13-dugga-exam", "2013-02-13-solutions", "2013-06-01-solutions"];
    const html = names.map((name) => `<a href="https://indomet.github.io/exam-archive/exams/pdf/chalmers/dat055/${name}.pdf">PDF</a>`);
    expect(indomet.examFilesOf(html.join(""), "https://x.example/courses/chalmers-dat055/").map((f) => f.kind)).toEqual([
      "quiz",
      "quiz",
      "exam",
    ]);
  });
});

describe("what the first pages of papers say", () => {
  it("drops minutes filed as an exam, and moves an exam to the course that it is of", () => {
    const papers = [paper("a", "DAT043", "2020-08-19"), paper("a", "DAT043", "2021-08-19"), paper("a", "IMS145", "2020-10-30")];
    expect(underTheirCourse(papers).map(({ code, date }) => `${code} ${date}`)).toEqual(["DAT043 2021-08-19", "SEE095 2020-10-30"]);
  });

  it("moves an exam to the day that it says itself, whatever its page says", () => {
    const url = "https://canvas.chalmers.se/courses/36868/files/4874395";
    const numbered = { ...paper("a", "MVE700", "2025"), paper: url, variant: "3", sitting: { number: 3, isStudyYear: true } };
    expect(onDayOfCover(numbered)).toEqual({ ...paper("a", "MVE700", "2026-08-20"), paper: url });
  });
});

describe("teachers' course pages", () => {
  it("reads the linked exams, and not the ones the teacher has commented out", () => {
    const html = `<a href="pre2020/2019-10-31.pdf">Exam 2019</a><!--<a href="2020-08-17.pdf">x</a>--><a href="2025-10-31.pdf">x</a>`;
    const papers = coursePages.papersOfPage(html, { codes: ["MTF053"], page: "https://courses.g3dflow.com/fluidmech/exams/" });
    expect(papers.map((p) => p.paper)).toEqual([
      "https://courses.g3dflow.com/fluidmech/exams/pre2020/2019-10-31.pdf",
      "https://courses.g3dflow.com/fluidmech/exams/2025-10-31.pdf",
    ]);
  });

  it("takes only the files of the course from a folder with several, each with its solutions", () => {
    const html = `<a href="MOP-EDA488%202022-03-14-Losningsforslag.pdf"></a><a href="MOP-2024-03-11-6hp-Losningsforslag.pdf"></a>
      <a href="MOP-2024-03-11-7,5hp-Losningsforslag.pdf"></a><a href="MOP-2026-Exempeltentamen-EDA488-Losningsforslag.pdf"></a>`;
    const papers = coursePages.papersOfPage(html, { codes: ["EDA488"], page: "https://a.example/exams/", together: /EDA488|-6hp/ });
    expect(papers.map((p) => [p.kind, p.date])).toEqual([
      ["exam", "2022-03-14"],
      ["exam", "2024-03-11"],
      ["mock-exam", "2026"],
    ]);
    expect(papers.every((p) => p.paper === p.solution)).toBe(true);
  });
});

const failOn = (failing: readonly number[]) => async (page: number) => {
  if (failing.includes(page)) throw new Error(`page ${page}`);
  return page;
};

describe("readMost", () => {
  it("leaves out a page that fails, and throws when many do", async () => {
    const leftOut = vi.fn<(error: unknown) => void>();
    expect(await readMost([1, 2, 3], 2, leftOut, failOn([2]))).toEqual([1, 3]);
    expect(leftOut).toHaveBeenCalledOnce();
    await expect(readMost([1, 2, 3], 2, leftOut, failOn([2, 3]))).rejects.toThrow("page 3");
  });
});

const mock = (variant: string, url: string): SourcedPaper => ({
  ...paper("a", "A1"),
  date: null,
  kind: "mock-exam",
  variant,
  paper: url,
});

describe("refreshPapers", () => {
  it("does not read a source without the keys it needs, and keeps its papers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const locked = { ...source("a", async () => [paper("a", "NEW")]), needs: ["A_KEY_THAT_IS_NOT_SET"] };
    expect(await refreshPapers([locked], [paper("a", "OLD")])).toEqual({ papers: [paper("a", "OLD")], failures: [] });
  });

  it("replaces the papers of the sources it reads, by course code and date", async () => {
    const sources = [
      source("a", async () => [paper("a", "B1"), paper("a", "A1")]),
      source("b", async () => [paper("b", "A1", "2018-01-15")]),
    ];
    expect(await refreshPapers(sources, [paper("a", "OLD"), paper("removed", "X")])).toEqual({
      papers: [paper("b", "A1", "2018-01-15"), paper("a", "A1"), paper("a", "B1")],
      failures: [],
    });
  });

  it("keeps the papers it did not find when a source went on without a page", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const partial = source("a", async (onLeftOut) => {
      onLeftOut(new Error("500"));
      return [{ ...paper("a", "A1"), paper: "https://a.example/new.pdf" }];
    });
    const { papers, failures } = await refreshPapers([partial], [paper("a", "A1"), paper("a", "B1")]);
    expect(papers).toEqual([{ ...paper("a", "A1"), paper: "https://a.example/new.pdf" }, paper("a", "B1")]);
    expect(failures).toEqual([]);
  });

  it("keeps each mock that it did not find when a source went on without a page", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const partial = source("a", async (onLeftOut) => {
      onLeftOut(new Error("500"));
      return [mock("1", "https://a.example/new.pdf")];
    });
    const { papers } = await refreshPapers([partial], [mock("1", "https://a.example/1.pdf"), mock("2", "https://a.example/2.pdf")]);
    expect(papers.map((p) => p.paper)).toEqual(["https://a.example/new.pdf", "https://a.example/2.pdf"]);
  });

  it("keeps every mock that it did not find among those with the same number", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const [first, second] = [mock("1", "https://a.example/1.pdf"), mock("1", "https://a.example/2.pdf")];
    const partial = source("a", async (onLeftOut) => {
      onLeftOut(new Error("500"));
      return [first];
    });
    expect((await refreshPapers([partial], [first, second])).papers).toEqual([first, second]);
  });

  it("keeps no mock that it found with another date when a source went on without a page", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const [first, second] = [mock("1", "https://a.example/1.pdf"), { ...mock("1", "https://a.example/2.pdf"), code: "B1" }];
    const read = { ...first, date: "2024-05-18", paper: "https://a.example/1-no-facit.pdf", solution: first.paper };
    const partial = source("a", async (onLeftOut) => {
      onLeftOut(new Error("500"));
      return [read];
    });
    const sameFile = { ...second, paper: first.paper };
    expect((await refreshPapers([partial], [{ ...first, date: "2024" }, sameFile])).papers).toEqual([read, sameFile]);
  });

  it("keeps the previous papers of a source that fails, loses most of them or links to something other than the web", async () => {
    const previous = ["down", "shrunk", "odd"].flatMap((name) => ["A1", "A2", "A3"].map((code) => paper(name, code)));
    const sources = [
      source("down", async () => {
        throw new Error("503");
      }),
      source("shrunk", async () => [paper("shrunk", "A1")]),
      source("odd", async () => ["A1", "A2", "A3"].map((code) => ({ ...paper("odd", code), paper: "javascript:alert(1)" }))),
    ];
    const { papers, failures } = await refreshPapers(sources, previous);
    expect(papers).toHaveLength(9);
    expect(papers).toEqual(expect.arrayContaining(previous));
    expect(failures.slice(0, 2)).toEqual(["down: 503", "shrunk: found 1 papers, and had 3"]);
    expect(failures[2]).toContain("odd: ");
  });
});
