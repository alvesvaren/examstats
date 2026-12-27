import { describe, expect, it } from "vitest";
import { examPagesOfText, itemsOfModules, sharedCoursesOf } from "./canvas.ts";
import { pairFiles, type LinkedMock } from "./file-name.ts";
import { examFilesOf, linksOfText, papersWithAccess } from "./page-links.ts";

const SITE = "https://canvas.chalmers.se";
const fileUrl = (id: number, course = 41345) => `${SITE}/courses/${course}/files/${id}`;

const item = (type: string, title: string) => `
  <li id="context_module_item_1" style="" class="
      context_module_item indent_0 ${type}
    "><span class="type_icon" title="Bilaga"></span><a title="${title}" class="ig-title" href="/courses/41345/modules/items/1">x</a></li>`;
const module = (name: string, ...items: string[]) =>
  `<div class="item-group-condensed context_module " aria-label="${name}" id="context_module_1">
     <ul class="ig-list items context_module_items ">${items.join("")}</ul></div>`;

const cell = (id: number, text: string) => `<td><a href="/courses/1/files/${id}">${text}</a></td>`;

/** Which exam of the year each link in `content` is read as, under the heading of a study year. */
const sittingsOf = (content: string) => {
  const html = `<h3>Tentor 2023/2024</h3><p>${content}</p>`;
  const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMA976", name: "" });
  return files.map((f) => `${f.url.split("/").at(-1)} ${f.sitting?.number}`);
};

describe("itemsOfModules", () => {
  it("reads the files with the module they are in, and the pages about exams", () => {
    const html =
      module("Föreläsningar", item("wiki_page WikiPage_1", "Vecka 1"), item("attachment Attachment_2", "F1.pdf")) +
      module("Gamla tentor", item("attachment Attachment_3", "240105.pdf"), item("wiki_page WikiPage_4", "2024"));
    const { files, pages } = itemsOfModules(html, `${SITE}/courses/41345`);
    expect(files.map(({ url, names }) => [url, ...names])).toEqual([
      [fileUrl(2), "F1.pdf"],
      [fileUrl(3), "240105.pdf"],
    ]);
    expect(files[1]?.context).toBe("Gamla tentor");
    expect(pages).toEqual(["page_id:4"]);
  });
});

describe("linksOfText", () => {
  // From a page of MVE580.
  const html = `<h3>Gamla tentor</h3><p><a class="instructure_file_link" title="mve580-2026-01-15-ordinarie-tenta.pdf"
    href="https://canvas.chalmers.se/courses/41345/files/4759283?verifier=abc&amp;wrap=1" target="_blank">Ordinarie tentamen</a> och
    <a title="Link" href="/courses/40000/files/7/download?wrap=1">lösning</a></p>
    <a href="http://www.math.chalmers.se/Math/tenta_200115.pdf">tenta</a> <a href="https://shop.example/tenta_200115.pdf">x</a>
    <a href="/courses/41345/assignments/1">Dugga</a>`;

  it("reads links to files on Canvas and other Chalmers sites, without the keys in their addresses", () => {
    expect(linksOfText(html, "Tentor", SITE).map(({ url }) => url)).toEqual([
      fileUrl(4759283),
      fileUrl(7, 40000),
      "http://www.math.chalmers.se/Math/tenta_200115.pdf",
    ]);
  });
});

describe("examPagesOfText", () => {
  it("finds the linked pages that can have exams", () => {
    const html = `<a href="/courses/1/pages/old-exams?x=1">Here</a> <a href="/courses/1/pages/4">Kurs-PM</a> <a href="/courses/1/pages/labs">Labs</a>`;
    expect(examPagesOfText(html)).toEqual(["old-exams", "4"]);
  });
});

const linkTo = (id: number, text: string) => `<a title="fil${id}.pdf" href="/courses/1/files/${id}">${text}</a>`;

/** The dates of files with `names` in a course created at `created_at`. */
const datesOf = (names: string[], created_at?: string) =>
  examFilesOf(
    names.map((name, i) => ({ url: fileUrl(i), names: [name], context: "", line: "" })),
    { course_code: "TMV211", name: "", created_at },
  ).map((f) => f.date);

const papersOn = (html: string, course_code: string) => examFilesOf(linksOfText(html, "Tentor", SITE), { course_code, name: "" });

describe("mock exams on Canvas", () => {
  it("reads each with its solutions, which the line before the link names", () => {
    // From a page of MVE780.
    const html = `<h3>Övningstentor</h3>
      <ul><li><a class="instructure_file_link" href="/courses/36/files/11?wrap=1">Övningstenta 1</a> <a href="/courses/36/files/12">Lösningar</a></li>
      <li><a href="/courses/36/files/21">Övningstenta 2</a> <a href="/courses/36/files/22">Lösningar</a></li></ul>
      <p><a title="MVE770:MVE780 Övningsdugga 1A.pdf" href="/courses/36/files/31">Övningsdugga 1A</a>, <a title="Formler.pdf" href="/courses/36/files/32">Formler</a></p>`;
    const papers = pairFiles(papersOn(html, "MVE780")).filter((p) => p.code === "MVE780");
    expect(papers.map(({ kind, variant, paper, solution }) => [kind, variant, paper, solution])).toEqual([
      ["mock-exam", "1", fileUrl(11, 36), fileUrl(12, 36)],
      ["mock-exam", "2", fileUrl(21, 36), fileUrl(22, 36)],
      ["mock-quiz", "1A", fileUrl(31, 36), null],
    ]);
  });

  it("keeps the real exams that teachers list as practice exams", () => {
    // From the modules of EDA452.
    const html = module(
      "Övningstentor med lösningar",
      item("attachment Attachment_1", "EDA433_EDA452_DIT792_Tentamen_2025_01_18_utan_lösningar.pdf"),
      item("attachment Attachment_2", "Tentamen_2023_04_03_med_lösning.pdf"),
      item("attachment Attachment_3", "Exempeltentamen1.pdf"),
      item("attachment Attachment_4", "Exempel tentamensuppgifter maskininstruktioner.pdf"),
    );
    const read = examFilesOf(itemsOfModules(html, `${SITE}/courses/41345`).files, { course_code: "EDA452", name: "" });
    expect(read.filter((f) => f.code === "EDA452").map((f) => [f.kind, f.date, f.hasSolution])).toEqual([
      ["exam", "2025-01-18", false],
      ["exam", "2023-04-03", true],
      ["mock-exam", null, false],
    ]);
  });

  it("keeps two mocks with the same name, each with the solutions after it on its line", () => {
    // From the pages of MVE655.
    const html = `<p>${linkTo(1, "Övningstenta")} (med ${linkTo(2, "lösningsförslag")})</p><p>${linkTo(3, "Övningstenta")} med ${linkTo(4, "lösningsförslag")}</p>`;
    const mocks = pairFiles(examFilesOf(linksOfText(html, "", SITE), { course_code: "MVE655", name: "", page: "1" }));
    expect(mocks.map(({ paper, solution }) => [paper, solution])).toEqual([
      [fileUrl(1, 1), fileUrl(2, 1)],
      [fileUrl(3, 1), fileUrl(4, 1)],
    ]);
  });

  it("reads the number of a mock from the words before its link", () => {
    // From a page of MVE120.
    const html = `<p>En första ${linkTo(1, "övningstentamen")}</p><p>En andra ${linkTo(2, "övningstentamen")} med ${linkTo(3, "lösningar.")}</p>`;
    const mocks = pairFiles(examFilesOf(linksOfText(html, "", SITE), { course_code: "MVE120", name: "", page: "0607" }));
    expect(mocks.map(({ variant, paper, solution }) => [variant, paper, solution])).toEqual([
      ["1", fileUrl(1, 1), null],
      ["2", fileUrl(2, 1), fileUrl(3, 1)],
    ]);
  });

  it("reads no year for a mock from digits that say a year after the page was in use", () => {
    // October 2009, from a page of 2011. As six digits it can be 10 September 2020.
    const links = linksOfText('<p><a title="200910ovningstenta.pdf" href="/courses/1/files/1">Övningstenta</a></p>', "", SITE);
    const dates = (created_at?: string) => examFilesOf(links, { course_code: "MVE120", name: "", created_at }).map((f) => f.date);
    expect(dates("2011-08-01T00:00:00Z")).toEqual([null]);
    expect(dates()).toEqual(["2020"]);
  });

  it("keeps the day of a mock from the last year that a page was in use", () => {
    const links = linksOfText(`<p>${linkTo(1, "Övningstenta 2016-05-14")}</p>`, "", SITE);
    const [mock] = examFilesOf(links, { course_code: "MVE120", name: "", created_at: "2011-08-01T00:00:00Z" });
    expect(mock!.date).toBe("2016-05-14");
  });

  it("takes a file that another link dates for the real exam that it is", () => {
    const html = `<p>${linkTo(1, "Tentamen 2023-01-10")}</p><p>Övningstenta: ${linkTo(1, "här")}</p>`;
    expect(papersOn(html, "MVE780").map((f) => [f.kind, f.date])).toEqual([["exam", "2023-01-10"]]);
  });
});

describe("examFilesOf", () => {
  const course = { course_code: "TDA357 / DIT622", name: "Databaser" };
  const read = (names: string[], context = "", line = "") =>
    examFilesOf([{ url: fileUrl(1), names, context, line }], course).map((f) => [f.code, f.date, f.hasPaper, f.hasSolution]);

  it("counts an exam for each code of the course and of the file", () => {
    expect(read(["TDA356_exam_230317_sol.pdf"])).toEqual([
      ["TDA357", "2023-03-17", false, true],
      ["DIT622", "2023-03-17", false, true],
      ["TDA356", "2023-03-17", false, true],
    ]);
  });

  it("reads the link and the file name together", () => {
    expect(read(["TDA357_240405.pdf", "Lösning"], "Gamla tentor")[0]).toEqual(["TDA357", "2024-04-05", false, true]);
    expect(read(["tes.pdf", "Tentamen 2024-04-05"])[0]).toEqual(["TDA357", "2024-04-05", true, false]);
  });

  it("takes the date before the link when the link and the file have none, unless there are several", () => {
    const html = `<h3>Gamla tentor</h3><p>2020-01-02 <a title="a.pdf" href="/courses/1/files/1">tes</a></p>
      <table><tr><td><p>April 26, 2023</p></td><td><a title="exam.pdf" href="/courses/1/files/2">Exam</a>,
      <a title="sol.pdf" href="/courses/1/files/3">Solutions</a></td></tr></table>`;
    expect(examFilesOf(linksOfText(html, "", SITE), { course_code: "MVE510", name: "" }).map((f) => [f.date, f.hasPaper])).toEqual([
      ["2020-01-02", true],
      ["2023-04-26", true],
      ["2023-04-26", false],
    ]);
    expect(read(["exam.pdf"], "Exams", "2022-01-03 and 2023-01-03")).toEqual([]);
  });

  it("reads the line when the link says nothing itself", () => {
    expect(read(["Länk", "pdf-fil"], "", "MVE635-tenta 2 juni 2023 med lösningar")[0]).toEqual(["TDA357", "2023-06-02", true, true]);
    expect(read(["Länk", "pdf-fil"], "", "Övningstenta 27 april 2024 med lösningar")[0]).toEqual(["TDA357", "2024-04-27", true, true]);
  });

  it("takes a file named by its date for an exam only when its place or name says so", () => {
    expect(read(["240405.pdf"], "Föreläsningar")).toEqual([]);
    expect(read(["240405.pdf"], "Gamla tentor")).toHaveLength(2);
    expect(read(["TMA285_MMA711_230117.pdf"], "Itô's integral")).toEqual([]);
    expect(read(["tda357_240405_tes.pdf"], "Filer")).toHaveLength(2);
    expect(read(["Lösningar 240405.pdf"], "Räkneövningar")).toEqual([]);
  });

  it("reads the date of a file from the name of its module", () => {
    const link = '<li id="context_module_item_1" class="Attachment_9"><a title="MVE610TMV186_210823.pdf">';
    const html = `<div class="item-group-condensed context_module" aria-label="Tentamen 21-08-23">${link}</a></li></div>`;
    const [file] = examFilesOf(itemsOfModules(html, `${SITE}/courses/1`).files, { course_code: "MVE610", name: "" });
    expect([file!.date, file!.otherDate]).toEqual(["2021-08-23", undefined]);
  });

  it("reads links that an old page writes in capitals or closes wrongly, and none that a comment hides", () => {
    const html = `<TR><TD>13 januari 2014 <A HREF="tenta_140113.pdf">Tenta</a<br></TD></TR>
      <!-- <a href="tenta_131022_lsg.pdf">L&ouml;sningar</a> -->
      <tr><td>27 augusti 2014 <a href="tenta_140827_lsg.pdf">L&ouml;sningar</a></td></tr>`;
    const links = linksOfText(html, "", "https://utb.math.chalmers.se/Math/");
    expect(examFilesOf(links, { course_code: "MVE055", name: "" }).map((f) => [f.date, f.hasPaper, f.hasSolution])).toEqual([
      ["2014-01-13", true, false],
      ["2014-08-27", false, true],
    ]);
  });

  it("reads addresses without quotes, and the letters of a name from before UTF-8", () => {
    const html = `<a href=Tentamen/20160603.pdf>Tentamen 3 juni 2016</a> <a href="L%F6sn%20tenta%2020160603.pdf">pdf</a>`;
    const links = linksOfText(html, "", "https://fy.chalmers.se/~teacher/");
    expect(links.map(({ url, names }) => [url, names[0]])).toEqual([
      ["https://fy.chalmers.se/~teacher/Tentamen/20160603.pdf", "20160603.pdf"],
      ["https://fy.chalmers.se/~teacher/L%F6sn%20tenta%2020160603.pdf", "Lösn tenta 20160603.pdf"],
    ]);
  });

  it("reads files that teachers share from Dropbox by their names", () => {
    const html = `<a href="https://www.dropbox.com/s/abc123/Omtenta_TMA044_20200107_l%C3%B6sningar.pdf?dl=0">200107 med lösningar</a>
      <a href="https://www.dropbox.com/sh/abc123/exams?dl=0">Gamla tentor 200107</a>`;
    const files = examFilesOf(linksOfText(html, "", SITE), { course_code: "TMA044", name: "" });
    expect(files.map((f) => [f.date, f.hasPaper, f.hasSolution])).toEqual([["2020-01-07", true, true]]);
  });

  it("reads a space that the address of an old file encodes twice", () => {
    const html = `<a href="E2%2520del1%2520dugga1%252013sep05.pdf">Dugga 1</a>`;
    const [file] = examFilesOf(linksOfText(html, "", "https://fy.chalmers.se/~teacher/"), { course_code: "FFY141", name: "" });
    expect(file!.date).toBe("2005-09-13");
  });

  it("reads before a link whether its file has the solutions too, or lacks them", () => {
    const html = `<p>Tenta 14/03/09 med lösningar <a href="tenta140309.pdf">PDF</a></p> <p><a href="050824.pdf">240805 (inga lösningar)</a></p>`;
    const files = examFilesOf(linksOfText(html, "Tentor", "https://www.math.chalmers.se/~teacher/"), { course_code: "TMV140", name: "" });
    expect(files.map((f) => [f.hasPaper, f.hasSolution])).toEqual([
      [true, true],
      [true, false],
    ]);
  });

  it("reads the date that follows a link", () => {
    const html = `<p>Här är <a title="tenta.pdf" href="/courses/1/files/1">tentan</a> från den 29 oktober 25 med
      <a title="lsg.pdf" href="/courses/1/files/2">lösningar</a>.</p>`;
    const files = examFilesOf(linksOfText(html, "", SITE), { course_code: "MVE025", name: "" });
    expect(files.map((f) => [f.date, f.hasPaper])).toEqual([
      ["2025-10-29", true],
      ["2025-10-29", false],
    ]);
  });

  it("reads which exam of the year in its heading a link is to", () => {
    const html = `<h3>Gamla tentor</h3><p><strong>Tentor 2023/2024:</strong></p><p>${linkTo(1, "Tenta 1")}, ${linkTo(2, "Lösningar")}</p>
      <p>2021 (en gick hemma)</p><p>Ordinarie ${linkTo(3, "tenta")}</p><p>Andra ${linkTo(4, "omtentan")} med ${linkTo(5, "lösningar")}</p>
      <p>Modelltenta 1, ${linkTo(6, "lösningar")}</p><p>${linkTo(7, "Tenta")}</p>
      <h3>Tentor utan år</h3><p>${linkTo(8, "Tenta 1")}</p><p>${linkTo(9, "Re-examination")} for 2024/2025</p>`;
    const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMA976", name: "" });
    expect(files.map((f) => [f.url.split("/").at(-1), f.date, f.sitting?.number, f.sitting?.isStudyYear])).toEqual([
      ["1", "2023", 1, true],
      ["2", "2023", 1, true],
      ["3", "2021", 1, false],
      ["4", "2021", 3, false],
      ["5", "2021", 3, false],
      ["9", "2024", 2, true],
      // The solutions of a mock exam, which has no year or number of its own.
      ["6", null, undefined, undefined],
    ]);
  });

  it("tells the first re-exam from the second, and leaves a re-exam that can be either", () => {
    expect(sittingsOf(`${linkTo(1, "Re-exam 1")}, ${linkTo(2, "Re-exam 2")} ${linkTo(3, "Solutions")}`)).toEqual(["1 2", "2 3", "3 3"]);
    expect(sittingsOf(`${linkTo(1, "Tenta 1")}, ${linkTo(2, "Omtenta")}, ${linkTo(3, "Lösning")}`)).toEqual(["1 1"]);
    expect(sittingsOf(`${linkTo(1, "Tenta 1")}, <a title="Omtenta1.pdf" href="/courses/1/files/2">Omtenta</a>`)).toEqual(["1 1", "2 2"]);
  });

  it("reads a study year from the name of a file or from its line", () => {
    const html = `<p>${linkTo(1, "Tenta1_2022-2023.pdf")}</p><ul><li>2022/23: ${linkTo(2, "Tenta 1")}</li><li>2022: ${linkTo(3, "Tenta 1")}</li></ul>`;
    const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMA976", name: "" });
    expect(files.map((f) => [f.date, f.sitting?.isStudyYear])).toEqual([
      ["2022", true],
      ["2022", true],
      ["2022", false],
    ]);
  });

  it("does not take the day of the next exam on the line", () => {
    const html = `<p>220115: ${linkTo(1, "Tenta")}, 220818: ${linkTo(2, "Tenta")}, 230113: ${linkTo(3, "Tenta")}</p>`;
    const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMA976", name: "" });
    expect(files.map((f) => `${f.url.split("/").at(-1)} ${f.date}`)).not.toContain("2 2023-01-13");
  });

  it("keeps the parts of a numbered exam apart", () => {
    const names = ["Tenta 1 2023 del A.pdf", "Tenta 1 2023 del B.pdf", "Lösning tenta 1 2023 del B.pdf"];
    const html = names.map((name, index) => `<p>${linkTo(index + 1, name)}</p>`).join("");
    const papers = pairFiles(examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMA976", name: "" }));
    expect(papers.map((p) => [p.variant, p.paper?.split("/").at(-1), p.solution?.split("/").at(-1)])).toEqual([
      ["1 A", "1", undefined],
      ["1 B", "2", "3"],
    ]);
  });

  it("reads the date after the link to an exam's solutions as the exam's too", () => {
    const html = `<p><a title="tenta3-HT21.pdf" href="/courses/1/files/1">Tenta</a> och
      <a title="sol-tenta3-HT21.pdf" href="/courses/1/files/2">lösningsförslag</a>, 18.08.22<br></p>`;
    const files = examFilesOf(linksOfText(html, "", SITE), { course_code: "TMA683", name: "" });
    expect(files.map((f) => f.date)).toEqual(["2022-08-18", "2022-08-18"]);
  });

  it("reads which course an exam is of from the heading of its column", () => {
    const html = `<h3>Gamla tentor</h3><table><tr><th>Datum</th><th>TMV137</th><th>MVE630</th><th>Svar</th></tr>
      <tr><th>Januari 2025</th>${cell(1, "Tentamen (PDF)")}${cell(2, "Tentamen (PDF)")}${cell(3, "Lösningar (PDF)")}</tr></table>`;
    const files = examFilesOf(linksOfText(html, "", SITE), { course_code: "TMV137/MVE630", name: "" });
    expect(files.map((f) => `${f.url.split("/").at(-1)} ${f.code}`)).toEqual(["1 TMV137", "2 MVE630", "3 TMV137", "3 MVE630"]);
  });

  it("reads a table with a row shorter than the cell beside it", () => {
    const html = `<table><tr><th>Datum</th><th rowspan="3">X</th></tr><tr></tr><tr>${cell(1, "tenta")}</tr></table>`;
    expect(linksOfText(html, "Tentor", SITE).map((link) => link.column)).toEqual(["Datum"]);
  });

  it("reads an empty link that an editor left behind only when the file's name has the date", () => {
    const html = `<p>2025-01-15: ${linkTo(1, "")}<a title="tenta_240112.pdf" href="/courses/1/files/2"></a>${linkTo(3, "tenta")}</p>`;
    const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMA976", name: "" });
    expect(files.map((f) => `${f.url.split("/").at(-1)} ${f.date}`)).toEqual(["3 2025-01-15", "2 2024-01-12"]);
  });

  it("counts the columns and rows that a cell takes up to find the heading of its column", () => {
    const wide = `<table><tr><th>Datum</th><th colspan="2">TMV137</th><th colspan="2">MVE630</th></tr>
      <tr><td>Januari 2025</td>${cell(1, "Tentamen")}<td></td>${cell(2, "Tentamen")}<td></td></tr></table>`;
    const tall = `<table><tr><th>År</th><th>Dag</th><th>TMV137</th><th>MVE630</th></tr>
      <tr><td rowspan="2">2025</td><td>2025-01-17</td><td></td><td></td></tr><tr><td>2025-08-21</td>${cell(1, "Tentamen")}${cell(2, "Tentamen")}</tr></table>`;
    for (const html of [wide, tall]) {
      const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMV137/MVE630", name: "" });
      expect(files.map((f) => `${f.url.split("/").at(-1)} ${f.code}`)).toEqual(["1 TMV137", "2 MVE630"]);
    }
  });

  it("gives courses that share a page their own exams when each has one, and all of them a shared one", () => {
    const html = `<p>Tentamen 2025-01-17, tes för <a title="tes1.pdf" href="/courses/1/files/1">TMV137</a>, tes för
      <a title="tes2.pdf" href="/courses/1/files/2">MVE630</a> och <a title="c.pdf" href="/courses/1/files/3">lösningar</a>.</p>
      <p><a title="tmv137_tenta_240112.pdf" href="/courses/1/files/4">tenta</a></p>`;
    const files = examFilesOf(linksOfText(html, "Tentor", SITE), { course_code: "TMV137/MVE630", name: "" });
    expect(files.map((f) => `${f.url.split("/").at(-1)} ${f.code}`)).toEqual([
      "1 TMV137",
      "2 MVE630",
      "3 TMV137",
      "3 MVE630",
      "4 TMV137",
      "4 MVE630",
    ]);
  });

  it("trusts the link that says when the exam was, when a page links to the file twice", () => {
    const links = ["", "Januari 2016"].map((text) => ({ url: fileUrl(1), names: ["tenta050116.pdf", text], context: "", line: "" }));
    expect(new Set(examFilesOf(links, course).map((f) => f.date))).toEqual(new Set(["2016-01-05"]));
  });

  it("reads six digits in the order that the other files of the folder have, or that the year of the course allows", () => {
    expect(datesOf(["tenta171220.pdf"])).toEqual(["2017-12-20"]);
    expect(
      datesOf(
        ["fints_260105.pdf", "fints_250607.pdf"].map((name) => `tenta_${name}`),
        "2024-09-24T00:00:00Z",
      ),
    ).toEqual(["2026-01-05", "2025-06-07"]);
    expect(datesOf(["tenta201217.pdf", "tenta310818.pdf"])).toEqual(["2017-12-20", "2018-08-31"]);
    expect(datesOf(["tenta201217.pdf", "tenta241015.pdf"], "2020-05-20T19:51:01Z")).toEqual(["2017-12-20", "2015-10-24"]);
  });
});

const file = (code: string, url: string) => ({
  code,
  url,
  date: "2024-01-04",
  kind: "exam" as const,
  hasPaper: true,
  hasSolution: false,
});

/** Answers for files called "locked", "gone" and anything else. */
const access = (url: string) => {
  if (url === "locked") return Promise.resolve("login" as const);
  return Promise.resolve(url === "gone" ? ("gone" as const) : ("open" as const));
};

const mock = (url: string, page: string) => ({ ...file("MVE635", url), kind: "mock-exam" as const, date: null, variant: "1", page });
const linksOf = async (...files: LinkedMock[]) => (await papersWithAccess(files, access)).map((p) => p.paper);

describe("papersWithAccess", () => {
  it("links the next copy of an exam when the newest needs a login, and keeps an exam without an open copy", async () => {
    const files = [file("MVE575", "locked"), file("MVE575", "older"), file("MVE335", "locked"), file("MVE090", "gone")];
    const papers = await papersWithAccess(files, access);
    expect(papers.map(({ code, paper, needsLogin }) => [code, paper, needsLogin])).toEqual([
      ["MVE575", "older", undefined],
      ["MVE335", "locked", ["paper"]],
    ]);
  });

  it("takes from a file that needs a login only what no open file has", async () => {
    const files = [{ ...file("MVE575", "locked"), hasSolution: true }, file("MVE575", "open")];
    expect(await papersWithAccess(files, access)).toMatchObject([{ paper: "open", solution: "locked", needsLogin: ["solution"] }]);
  });

  it("keeps a mock that needs a login beside another with the same number on its page, and links an open copy on another page", async () => {
    expect(await linksOf(mock("locked", "2025"), mock("open", "2025"))).toEqual(["locked", "open"]);
    expect(await linksOf(mock("locked", "2025"), mock("open", "2024"))).toEqual(["open"]);
  });

  it("links an open copy of a mock that needs a login when only one of the pages has its day", async () => {
    const [ofYear, ofDay] = [{ date: "2024" }, { date: "2024-04-27" }];
    expect(await linksOf({ ...mock("locked", "2025"), ...ofYear }, { ...mock("open", "2024"), ...ofDay })).toEqual(["open"]);
    expect(await linksOf({ ...mock("locked", "2025"), ...ofDay }, { ...mock("open", "2024"), ...ofYear })).toEqual(["open"]);
    const otherDay = { ...mock("open", "2024"), date: "2024-05-18" };
    expect(await linksOf({ ...mock("locked", "2025"), ...ofDay }, otherDay)).toEqual(["locked", "open"]);
  });

  it("drops a file under only its year when another page has its month", async () => {
    const both = { ...file("MVE090", "ht11a"), hasSolution: true };
    const papers = await papersWithAccess(
      [
        { ...both, date: "2011" },
        { ...both, date: "2011-10" },
      ],
      () => Promise.resolve("open"),
    );
    expect(papers.map(({ date }) => date)).toEqual(["2011-10"]);
  });
});

const courseOf = (id: number, code: string) => ({ id, course_code: code, name: "" });

describe("sharedCoursesOf", () => {
  it("keeps the courses of the University of Gothenburg that Chalmers shares, under Chalmers' code", () => {
    const shared = sharedCoursesOf([
      courseOf(1, "MMG710 Autumn 26"),
      courseOf(2, "MMA150 Spring 26"),
      courseOf(3, "MMGF20/LGMA50/MVE765 V26"),
    ]);
    expect(shared.map((c) => [c.id, c.course_code])).toEqual([
      [1, "TMA362"],
      [3, "MVE765"],
    ]);
  });
});
