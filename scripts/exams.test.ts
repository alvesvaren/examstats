import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { SourcedPaper } from "../src/domain/exam-papers.ts";
import { courseCodesOf, papersOfPage } from "./exam-sources/chalmerstenta.ts";
import * as coursePages from "./exam-sources/course-pages.ts";
import { onDayOfCover, underTheirCourse } from "./exam-sources/covers.ts";
import * as ftek from "./exam-sources/ftek.ts";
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
import { examFilesOf } from "./exam-sources/google-drive.ts";
import * as indomet from "./exam-sources/indomet.ts";
import type { ExamSource } from "./exam-sources/source.ts";
import { refreshPapers } from "./exams.ts";
import { readMost } from "./map-concurrent.ts";

const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");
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

  it("reads sitemap course codes and every row, handling combined, missing, partial and malformed entries", () => {
    const sitemap = "<urlset><url><loc>https://x.se/about</loc></url><url>\n<loc>https://x.se/kurs/DAT038</loc></url></urlset>";
    expect(courseCodesOf(sitemap)).toEqual(["DAT038"]);
    expect(papers).toHaveLength(30);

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

    expect(papers.find((p) => p.paper === file("201904xx-tenta"))).toMatchObject({ date: "2019-04" });
    expect(["2005-??-?2", "????-10-22", "2023-02-30"].map((date) => papersOfPage(pageWithDate(date), "A")[0]!.date)).toEqual([
      "2005",
      null,
      "2023-02",
    ]);

    expect(() => papersOfPage("<h1>Moved</h1>", "DAT038")).toThrow("DAT038: no table of exams");
    const row = "<tr><td>Datum</td></tr><tr><td>2019-01-15</td><td>Tenta</td><td>Borttagen</td><td>[Saknas]</td></tr>";
    expect(() => papersOfPage(row, "DAT038")).toThrow("DAT038: cannot read the row");
  });
});

const ftekPage = (...paths: string[]) =>
  paths.map((path) => `<li><a href='https://ftek.se/wp-content/uploads/vbl-documents/abc123/${path}.pdf'>x</a></li>`).join("");

describe("ftek.se", () => {
  const papers = ftek.papersOfPage(fixture("ftek-course.html"));
  const folder = "https://ftek.se/wp-content/uploads/vbl-documents/ess117";

  it("reads course index, exams/quizzes, dates, pairing, and ignores non-exams and KTH folders", () => {
    const links = ["tma970/", "tma970/", "tma373-2/", "kandxxx/"].map((page) => `<a href="https://ftek.se/kurs/${page}">x</a>`);
    expect(ftek.coursePagesOf(links.join(""))).toEqual(["tma970", "tma373-2"]);
    expect(papers.filter((p) => p.kind === "quiz")).toHaveLength(12);
    expect(papers.filter((p) => p.kind === "exam")).toHaveLength(61);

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

    const [exam, ...others] = ftek.papersOfPage(ftekPage("Tentor/a_2019-01-15_T", "Tentor/a_2019-01-15_L", "Tentor/a_2020-01-15_L"));
    expect(others).toEqual([]);
    expect(exam).toMatchObject({ paper: expect.stringContaining("15_T.pdf"), solution: expect.stringContaining("2019-01-15_L.pdf") });

    const names = ["a_2011_08_15_TL", "a_2017-10-6_T", "a_2017-10_TL", "a_2013-08-xx_T", "Exam 20190116", "a_2023-06-09 _Tl"];
    expect(ftek.papersOfPage(ftekPage(...names.map((name) => `Tentor/${name}`))).map((p) => p.date)).toEqual([
      "2011-08-15",
      "2017-10-06",
      "2017-10",
      "2013-08",
      "2019-01-16",
      "2023-06-09",
    ]);

    const skipped = ["Tentor/a_2022_exempel-3_TL", "Tentor/a_2012-2013_TL", "Tentor/a_-_okand1_TL", "KTH Tentor/a_2012-10-17_T"];
    expect(ftek.papersOfPage(ftekPage(...skipped))).toEqual([]);
  });
});

describe("Google Drive folders", () => {
  it("takes the nearest folder course code plus codes from the file name, skipping non-PDFs", () => {
    const items = [
      { id: "1", name: "BOM356_ACE235_Tes_med_lösningsförslag_231026.pdf", type: "application/pdf" },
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
const readAll = (readPath: typeof readDslPath, paths: string[]) => paths.flatMap(readPath).map((f) => [f.code, f.date, f.hasSolution]);

describe("GitHub archives", () => {
  it("reads SKIP exams/solutions and filters out student hand-ins", () => {
    expect(readSkip("exams/DIT392/2023-08-17/Combined-TDA384_DIT392-230817-official.pdf")).toEqual([
      ["TDA384", "2023-08-17", true, true],
      ["DIT392", "2023-08-17", true, true],
    ]);
    expect(readSkip("exams/DIT633/2022-03-99/Exam-DIT632-220399.pdf")).toEqual([["DIT632", "2022-03", true, false]]);
    expect(readSkip("exams/DIT008/2024-10-28/Answer-DIT008-241028-official.pdf")).toEqual([["DIT008", "2024-10-28", false, true]]);
    expect(readSkip("exams/DAT050/2023-08-23/Answer-DAT050-230823-DAT050_0014_OPU.pdf")).toEqual([]);
    expect(readSkip("exams/DAT246/2024-10-28/Combined-DAT246-241028-DAT246_0037_JBJ.pdf")).toEqual([]);
  });

  it("reads data structures exams, campus variants, and skips DIT961/cover/old archives", () => {
    const files = ["2026-10-28/Exam 2026-10-28.pdf", "2022-06-04/others-solution.pdf"].map((path) => readDataStructuresPath(path)[0]);
    expect(files).toEqual([
      { code: "DAT038", date: "2026-10-28", kind: "exam", hasPaper: true, hasSolution: false },
      { code: "DAT038", date: "2022-06-04", kind: "exam", hasPaper: false, hasSolution: true },
    ]);
    const campuses = ["2022-03-15/exam-johanneberg.pdf", "2022-03-15/exam-lindholmen.pdf"].flatMap(readDataStructuresPath);
    expect(new Set(campuses.map(({ variant }) => variant))).toEqual(new Set(["Johanneberg", "Lindholmen"]));
    expect(
      ["2022-01-13/DIT961/exam.pdf", "2023-01-12/cover-page.pdf", "old exams/DAT036/2001-12/exam.pdf"].flatMap(readDataStructuresPath),
    ).toEqual([]);
  });

  it.each([
    [
      "intro Python",
      readPythonPath,
      [
        "unsolved/exam-june-2021-tin214.pdf",
        "unsolved/python-omtenta-201010.pdf",
        "2303/facit.org",
        "2310/python_exam_2310.pdf",
        "2303/q1.py",
      ],
      [
        ["TIN214", "2021-06", false],
        ["DAT455", "2020-10-10", false],
        ["DAT445", "2023-03", true],
      ],
    ],
    [
      "advanced Python",
      readAdvancedPythonPath,
      ["exams/solutions_2026_08.py", "exams/exam_2026_04 Q4 API.pdf", "exams/demo_exam_HT26_1.md"],
      [
        ["DAT515", "2026-08", true],
        ["DAT516", "2026-08", true],
        ["DAT690", "2026-08", true],
      ],
    ],
    [
      "scientific Python",
      readScientificPythonPath,
      [
        "previous_exams/exam_2024-08/exam_2024-08.md",
        "previous_exams/exam_2024-08/question1.py",
        "previous_exams/problems_not_used_yet/q2_solar_surface/solar_surface.py",
      ],
      [["DAT171", "2024-08", false]],
    ],
    [
      "DSL",
      readDslPath,
      ["Exam/2024-03/Solution_2024-03.pdf", "Exam/2023-08/Exam_2023_08.pdf", "Exam/2016-Practice/PracticeExam.pdf"],
      [
        ["DAT326", "2024-03", true],
        ["DAT326", "2023-08", false],
      ],
    ],
    [
      "AFP",
      readAfpPath,
      ["lout/assets/exams/2026-03-solved.pdf", "lout/assets/exams/2014-08/2014-08.pdf"],
      [
        ["TDA342", "2026-03", true],
        ["TDA342", "2014-08", false],
      ],
    ],
    [
      "PLT",
      readPltPath,
      ["exams/solutions-plt-2022-3.pdf"],
      [
        ["DAT151", "2022-08", true],
        ["DAT150", "2022-08", true],
      ],
    ],
    [
      "applied ML",
      readAppliedMlPath,
      [
        "DAT341_Applied_machine_learning/Exam/DIT867_DAT341_2023_mar.pdf",
        "DAT341_Applied_machine_learning/Exam/DAT341_Take-home exam.pdf",
        "DAT341_Applied_machine_learning/Exam/DIT866_DAT340_2019_mar.pdf",
      ],
      [
        ["DIT867", "2023-03", false],
        ["DAT341", "2023-03", false],
      ],
    ],
    [
      "vector fields",
      readVectorFieldsPath,
      ["doc/static/2019/pub/download/tentamina/ffm232-150817_losn.pdf", "doc/pub/download/tentamina/tent2208variant1_losn.pdf"],
      [
        ["FFM232", "2015-08-17", true],
        ["FFM234", "2022-08", true],
      ],
    ],
  ])("reads %s repository paths", (_, readPath, paths, expected) => {
    expect(readAll(readPath, paths)).toEqual(expected);
  });
});

describe("indomet.github.io", () => {
  const page = "https://indomet.github.io/exam-archive/courses/chalmers-university-of-technology-university-of-gothenburg-dat360-dit345/";

  it("reads Chalmers sitemap pages, multi-code course files, and quiz-day solutions", () => {
    const others = page.replace("chalmers-university-of-technology-", "");
    expect(indomet.coursePagesOf(`<loc>${page}</loc><loc>${page}</loc><loc>${others}</loc>`)).toEqual([page]);

    const pdf = "https://indomet.github.io/exam-archive/exams/pdf/gu/dit345/2022-01-05-exam-with-solutions.pdf";
    const exam = { date: "2022-01-05", kind: "exam", hasPaper: true, hasSolution: true, url: pdf };
    expect(indomet.examFilesOf(`<a href="${page}">x</a><a class="pdf" href="${pdf}" rel="nofollow">PDF</a>`, page)).toMatchObject([
      { ...exam, code: "DAT360" },
      { ...exam, code: "DIT345" },
    ]);

    const html = ["2013-02-13-dugga-exam", "2013-02-13-solutions", "2013-06-01-solutions"]
      .map((name) => `<a href="https://indomet.github.io/exam-archive/exams/pdf/chalmers/dat055/${name}.pdf">PDF</a>`)
      .join("");
    expect(indomet.examFilesOf(html, "https://x.example/courses/chalmers-dat055/").map((f) => f.kind)).toEqual(["quiz", "quiz", "exam"]);
  });
});

describe("covers and teachers' course pages", () => {
  it("applies cover-page course and date overrides", () => {
    const papers = [paper("a", "DAT043", "2020-08-19"), paper("a", "DAT043", "2021-08-19"), paper("a", "IMS145", "2020-10-30")];
    expect(underTheirCourse(papers).map(({ code, date }) => `${code} ${date}`)).toEqual(["DAT043 2021-08-19", "SEE095 2020-10-30"]);

    const url = "https://canvas.chalmers.se/courses/36868/files/4874395";
    const numbered = { ...paper("a", "MVE700", "2025"), paper: url, variant: "3", sitting: { number: 3, isStudyYear: true } };
    expect(onDayOfCover(numbered)).toEqual({ ...paper("a", "MVE700", "2026-08-20"), paper: url });
  });

  it("reads active links on teachers' pages and filters shared folders with together", () => {
    const html = `<a href="pre2020/2019-10-31.pdf">Exam 2019</a><!--<a href="2020-08-17.pdf">x</a>--><a href="2025-10-31.pdf">x</a>`;
    expect(
      coursePages.papersOfPage(html, { codes: ["MTF053"], page: "https://courses.g3dflow.com/fluidmech/exams/" }).map((p) => p.paper),
    ).toEqual([
      "https://courses.g3dflow.com/fluidmech/exams/pre2020/2019-10-31.pdf",
      "https://courses.g3dflow.com/fluidmech/exams/2025-10-31.pdf",
    ]);

    const folder = `<a href="MOP-EDA488%202022-03-14-Losningsforslag.pdf"></a><a href="MOP-2024-03-11-6hp-Losningsforslag.pdf"></a>
      <a href="MOP-2024-03-11-7,5hp-Losningsforslag.pdf"></a><a href="MOP-2026-Exempeltentamen-EDA488-Losningsforslag.pdf"></a>`;
    const combined = coursePages.papersOfPage(folder, { codes: ["EDA488"], page: "https://a.example/exams/", together: /EDA488|-6hp/ });
    expect(combined.map((p) => p.date)).toEqual(["2022-03-14", "2024-03-11"]);
    expect(combined.every((p) => p.paper === p.solution)).toBe(true);
  });
});

const failOn = (failing: readonly number[]) => async (page: number) => {
  if (failing.includes(page)) throw new Error(`page ${page}`);
  return page;
};

describe("readMost and refreshPapers", () => {
  it("tolerates a few failed pages in readMost and throws once too many fail", async () => {
    const leftOut = vi.fn<(error: unknown) => void>();
    expect(await readMost([1, 2, 3], 2, leftOut, failOn([2]))).toEqual([1, 3]);
    expect(leftOut).toHaveBeenCalledOnce();
    await expect(readMost([1, 2, 3], 2, leftOut, failOn([2, 3]))).rejects.toThrow("page 3");
  });

  it("skips unconfigured sources, replaces refreshed ones, merges partial crawls, and guards failures", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const locked = { ...source("a", async () => [paper("a", "NEW")]), needs: ["A_KEY_THAT_IS_NOT_SET"] };
    expect(await refreshPapers([locked], [paper("a", "OLD")])).toEqual({ papers: [paper("a", "OLD")], failures: [] });

    const sources = [
      source("a", async () => [paper("a", "B1"), paper("a", "A1")]),
      source("b", async () => [paper("b", "A1", "2018-01-15")]),
    ];
    expect(await refreshPapers(sources, [paper("a", "OLD"), paper("removed", "X")])).toEqual({
      papers: [paper("b", "A1", "2018-01-15"), paper("a", "A1"), paper("a", "B1")],
      failures: [],
    });

    const partial = source("a", async (onLeftOut) => {
      onLeftOut(new Error("500"));
      return [{ ...paper("a", "A1"), paper: "https://a.example/new.pdf" }];
    });
    expect(await refreshPapers([partial], [paper("a", "A1"), paper("a", "B1")])).toEqual({
      papers: [{ ...paper("a", "A1"), paper: "https://a.example/new.pdf" }, paper("a", "B1")],
      failures: [],
    });

    const previous = ["down", "shrunk", "odd"].flatMap((name) => ["A1", "A2", "A3"].map((code) => paper(name, code)));
    const guarded = [
      source("down", async () => {
        throw new Error("503");
      }),
      source("shrunk", async () => [paper("shrunk", "A1")]),
      source("odd", async () => ["A1", "A2", "A3"].map((code) => ({ ...paper("odd", code), paper: "javascript:alert(1)" }))),
    ];
    const { papers, failures } = await refreshPapers(guarded, previous);
    expect(papers).toHaveLength(9);
    expect(papers).toEqual(expect.arrayContaining(previous));
    expect(failures.slice(0, 2)).toEqual(["down: 503", "shrunk: found 1 papers, and had 3"]);
    expect(failures[2]).toContain("odd: ");
  });
});
