import { describe, expect, it } from "vitest";
import { examPagesOfText, itemsOfModules, sharedCoursesOf } from "./canvas.ts";
import { pairFiles } from "./file-name.ts";
import { examFilesOf, linksOfText, papersWithAccess } from "./page-links.ts";

const SITE = "https://canvas.chalmers.se";
const fileUrl = (id: number, course = 41345) => `${SITE}/courses/${course}/files/${id}`;
const idOf = (url?: string | null) => url?.split("/").at(-1);
const fromHtml = (html: string, code = "TMA976", context = "Tentor", base = SITE) =>
  examFilesOf(linksOfText(html, context, base), { course_code: code, name: "" });

const item = (type: string, title: string) =>
  `<li id="context_module_item_1" class="context_module_item indent_0 ${type}"><span class="type_icon"></span><a title="${title}" class="ig-title" href="/courses/41345/modules/items/1">x</a></li>`;
const module = (name: string, ...items: string[]) =>
  `<div class="item-group-condensed context_module " aria-label="${name}" id="context_module_1"><ul class="ig-list items context_module_items ">${items.join("")}</ul></div>`;
const cell = (id: number, text: string) => `<td><a href="/courses/1/files/${id}">${text}</a></td>`;
const linkTo = (id: number, text: string) => `<a title="fil${id}.pdf" href="/courses/1/files/${id}">${text}</a>`;
const sittingsOf = (content: string) =>
  fromHtml(`<h3>Tentor 2023/2024</h3><p>${content}</p>`).map((f) => `${idOf(f.url)} ${f.sitting?.number}`);
const datesOf = (names: string[], created_at?: string) =>
  examFilesOf(
    names.map((name, i) => ({ url: fileUrl(i), names: [name], context: "", line: "" })),
    { course_code: "TMV211", name: "", created_at },
  ).map((f) => f.date);

describe("itemsOfModules, linksOfText and examPagesOfText", () => {
  it("reads module attachments with context, exam pages, and sanitized Chalmers file links", () => {
    const modHtml =
      module("Föreläsningar", item("wiki_page WikiPage_1", "Vecka 1"), item("attachment Attachment_2", "F1.pdf")) +
      module("Gamla tentor", item("attachment Attachment_3", "240105.pdf"), item("wiki_page WikiPage_4", "2024"));
    const { files, pages } = itemsOfModules(modHtml, `${SITE}/courses/41345`);
    expect(files.map(({ url, names }) => [url, ...names])).toEqual([
      [fileUrl(2), "F1.pdf"],
      [fileUrl(3), "240105.pdf"],
    ]);
    expect(files[1]?.context).toBe("Gamla tentor");
    expect(pages).toEqual(["page_id:4"]);

    const textHtml = `<h3>Gamla tentor</h3><p><a class="instructure_file_link" title="mve580-2026-01-15-ordinarie-tenta.pdf"
      href="https://canvas.chalmers.se/courses/41345/files/4759283?verifier=abc&amp;wrap=1" target="_blank">Ordinarie tentamen</a> och
      <a title="Link" href="/courses/40000/files/7/download?wrap=1">lösning</a></p>
      <a href="http://www.math.chalmers.se/Math/tenta_200115.pdf">tenta</a> <a href="https://shop.example/tenta_200115.pdf">x</a>
      <a href="/courses/41345/assignments/1">Dugga</a>`;
    expect(linksOfText(textHtml, "Tentor", SITE).map(({ url }) => url)).toEqual([
      fileUrl(4759283),
      fileUrl(7, 40000),
      "http://www.math.chalmers.se/Math/tenta_200115.pdf",
    ]);

    const pagesHtml = `<a href="/courses/1/pages/old-exams?x=1">Here</a> <a href="/courses/1/pages/4">Kurs-PM</a> <a href="/courses/1/pages/labs">Labs</a>`;
    expect(examPagesOfText(pagesHtml)).toEqual(["old-exams", "4"]);
  });
});

describe("examFilesOf", () => {
  const course = { course_code: "TDA357 / DIT622", name: "Databaser" };
  const read = (names: string[], context = "", line = "") =>
    examFilesOf([{ url: fileUrl(1), names, context, line }], course).map((f) => [f.code, f.date, f.hasPaper, f.hasSolution]);

  it("counts each course code, combines link and filename, and uses line or context only when unambiguous", () => {
    expect(read(["TDA356_exam_230317_sol.pdf"])).toEqual([
      ["TDA357", "2023-03-17", false, true],
      ["DIT622", "2023-03-17", false, true],
      ["TDA356", "2023-03-17", false, true],
    ]);
    expect(read(["TDA357_240405.pdf", "Lösning"], "Gamla tentor")[0]).toEqual(["TDA357", "2024-04-05", false, true]);
    expect(read(["tes.pdf", "Tentamen 2024-04-05"])[0]).toEqual(["TDA357", "2024-04-05", true, false]);
    expect(read(["Länk", "pdf-fil"], "", "MVE635-tenta 2 juni 2023 med lösningar")[0]).toEqual(["TDA357", "2023-06-02", true, true]);
    expect(read(["Länk", "pdf-fil"], "", "Övningstenta 27 april 2024 med lösningar")).toEqual([]);
    expect(read(["exam.pdf"], "Exams", "2022-01-03 and 2023-01-03")).toEqual([]);
    expect(read(["240405.pdf"], "Föreläsningar")).toEqual([]);
    expect(read(["240405.pdf"], "Gamla tentor")).toHaveLength(2);
    expect(read(["TMA285_MMA711_230117.pdf"], "Itô's integral")).toEqual([]);
    expect(read(["tda357_240405_tes.pdf"], "Filer")).toHaveLength(2);
    expect(read(["Lösningar 240405.pdf"], "Räkneövningar")).toEqual([]);
  });

  it("reads dates from module names, surrounding text, legacy HTML, Dropbox links and double-encoded paths", () => {
    const modLink = '<li id="context_module_item_1" class="Attachment_9"><a title="MVE610TMV186_210823.pdf">';
    const modHtml = `<div class="item-group-condensed context_module" aria-label="Tentamen 21-08-23">${modLink}</a></li></div>`;
    const [modFile] = examFilesOf(itemsOfModules(modHtml, `${SITE}/courses/1`).files, { course_code: "MVE610", name: "" });
    expect([modFile!.date, modFile!.otherDate]).toEqual(["2021-08-23", undefined]);

    const beforeHtml = `<h3>Gamla tentor</h3><p>2020-01-02 <a title="a.pdf" href="/courses/1/files/1">tes</a></p>
      <table><tr><td><p>April 26, 2023</p></td><td><a title="exam.pdf" href="/courses/1/files/2">Exam</a>,
      <a title="sol.pdf" href="/courses/1/files/3">Solutions</a></td></tr></table>`;
    expect(fromHtml(beforeHtml, "MVE510", "").map((f) => [f.date, f.hasPaper])).toEqual([
      ["2020-01-02", true],
      ["2023-04-26", true],
      ["2023-04-26", false],
    ]);

    const legacyHtml = `<TR><TD>13 januari 2014 <A HREF="tenta_140113.pdf">Tenta</a<br></TD></TR>
      <!-- <a href="tenta_131022_lsg.pdf">L&ouml;sningar</a> -->
      <tr><td>27 augusti 2014 <a href="tenta_140827_lsg.pdf">L&ouml;sningar</a></td></tr>`;
    expect(
      fromHtml(legacyHtml, "MVE055", "", "https://utb.math.chalmers.se/Math/").map((f) => [f.date, f.hasPaper, f.hasSolution]),
    ).toEqual([
      ["2014-01-13", true, false],
      ["2014-08-27", false, true],
    ]);

    const latin1 = `<a href=Tentamen/20160603.pdf>Tentamen 3 juni 2016</a> <a href="L%F6sn%20tenta%2020160603.pdf">pdf</a>`;
    expect(linksOfText(latin1, "", "https://fy.chalmers.se/~teacher/").map(({ url, names }) => [url, names[0]])).toEqual([
      ["https://fy.chalmers.se/~teacher/Tentamen/20160603.pdf", "20160603.pdf"],
      ["https://fy.chalmers.se/~teacher/L%F6sn%20tenta%2020160603.pdf", "Lösn tenta 20160603.pdf"],
    ]);

    const dropbox = `<a href="https://www.dropbox.com/s/abc123/Omtenta_TMA044_20200107_l%C3%B6sningar.pdf?dl=0">200107 med lösningar</a>
      <a href="https://www.dropbox.com/sh/abc123/exams?dl=0">Gamla tentor 200107</a>`;
    expect(fromHtml(dropbox, "TMA044", "").map((f) => [f.date, f.hasPaper, f.hasSolution])).toEqual([["2020-01-07", true, true]]);

    expect(
      fromHtml(`<a href="E2%2520del1%2520dugga1%252013sep05.pdf">Dugga 1</a>`, "FFY141", "", "https://fy.chalmers.se/~teacher/")[0]!.date,
    ).toBe("2005-09-13");

    const solHint = `<p>Tenta 14/03/09 med lösningar <a href="tenta140309.pdf">PDF</a></p> <p><a href="050824.pdf">240805 (inga lösningar)</a></p>`;
    expect(fromHtml(solHint, "TMV140", "Tentor", "https://www.math.chalmers.se/~teacher/").map((f) => [f.hasPaper, f.hasSolution])).toEqual(
      [
        [true, true],
        [true, false],
      ],
    );

    const trailing = `<p>Här är <a title="tenta.pdf" href="/courses/1/files/1">tentan</a> från den 29 oktober 25 med <a title="lsg.pdf" href="/courses/1/files/2">lösningar</a>.</p>`;
    expect(fromHtml(trailing, "MVE025", "").map((f) => [f.date, f.hasPaper])).toEqual([
      ["2025-10-29", true],
      ["2025-10-29", false],
    ]);

    const afterSol = `<p><a title="tenta3-HT21.pdf" href="/courses/1/files/1">Tenta</a> och <a title="sol-tenta3-HT21.pdf" href="/courses/1/files/2">lösningsförslag</a>, 18.08.22<br></p>`;
    expect(fromHtml(afterSol, "TMA683", "").map((f) => f.date)).toEqual(["2022-08-18", "2022-08-18"]);
  });

  it("reads numbered sittings under year headings and keeps parts and neighbouring dates apart", () => {
    const html = `<h3>Gamla tentor</h3><p><strong>Tentor 2023/2024:</strong></p><p>${linkTo(1, "Tenta 1")}, ${linkTo(2, "Lösningar")}</p>
      <p>2021 (en gick hemma)</p><p>Ordinarie ${linkTo(3, "tenta")}</p><p>Andra ${linkTo(4, "omtentan")} med ${linkTo(5, "lösningar")}</p>
      <p>Modelltenta 1, ${linkTo(6, "lösningar")}</p><p>${linkTo(7, "Tenta")}</p>
      <h3>Tentor utan år</h3><p>${linkTo(8, "Tenta 1")}</p><p>${linkTo(9, "Re-examination")} for 2024/2025</p>`;
    expect(fromHtml(html).map((f) => [idOf(f.url), f.date, f.sitting?.number, f.sitting?.isStudyYear])).toEqual([
      ["1", "2023", 1, true],
      ["2", "2023", 1, true],
      ["3", "2021", 1, false],
      ["4", "2021", 3, false],
      ["5", "2021", 3, false],
      ["9", "2024", 2, true],
    ]);

    expect(sittingsOf(`${linkTo(1, "Re-exam 1")}, ${linkTo(2, "Re-exam 2")} ${linkTo(3, "Solutions")}`)).toEqual(["1 2", "2 3", "3 3"]);
    expect(sittingsOf(`${linkTo(1, "Tenta 1")}, ${linkTo(2, "Omtenta")}, ${linkTo(3, "Lösning")}`)).toEqual(["1 1"]);
    expect(sittingsOf(`${linkTo(1, "Tenta 1")}, <a title="Omtenta1.pdf" href="/courses/1/files/2">Omtenta</a>`)).toEqual(["1 1", "2 2"]);

    const studyYears = `<p>${linkTo(1, "Tenta1_2022-2023.pdf")}</p><ul><li>2022/23: ${linkTo(2, "Tenta 1")}</li><li>2022: ${linkTo(3, "Tenta 1")}</li></ul>`;
    expect(fromHtml(studyYears).map((f) => [f.date, f.sitting?.isStudyYear])).toEqual([
      ["2022", true],
      ["2022", true],
      ["2022", false],
    ]);

    const multi = `<p>220115: ${linkTo(1, "Tenta")}, 220818: ${linkTo(2, "Tenta")}, 230113: ${linkTo(3, "Tenta")}</p>`;
    expect(fromHtml(multi).map((f) => `${idOf(f.url)} ${f.date}`)).not.toContain("2 2023-01-13");

    const partHtml = ["Tenta 1 2023 del A.pdf", "Tenta 1 2023 del B.pdf", "Lösning tenta 1 2023 del B.pdf"]
      .map((name, i) => `<p>${linkTo(i + 1, name)}</p>`)
      .join("");
    expect(pairFiles(fromHtml(partHtml)).map((p) => [p.variant, idOf(p.paper), idOf(p.solution)])).toEqual([
      ["1 A", "1", undefined],
      ["1 B", "2", "3"],
    ]);

    const emptyLink = `<p>2025-01-15: ${linkTo(1, "")}<a title="tenta_240112.pdf" href="/courses/1/files/2"></a>${linkTo(3, "tenta")}</p>`;
    expect(fromHtml(emptyLink).map((f) => `${idOf(f.url)} ${f.date}`)).toEqual(["3 2025-01-15", "2 2024-01-12"]);
  });

  it("assigns courses from table column headings (with colspan/rowspan) and per-link text", () => {
    const basic = `<h3>Gamla tentor</h3><table><tr><th>Datum</th><th>TMV137</th><th>MVE630</th><th>Svar</th></tr>
      <tr><th>Januari 2025</th>${cell(1, "Tentamen (PDF)")}${cell(2, "Tentamen (PDF)")}${cell(3, "Lösningar (PDF)")}</tr></table>`;
    expect(fromHtml(basic, "TMV137/MVE630", "").map((f) => `${idOf(f.url)} ${f.code}`)).toEqual([
      "1 TMV137",
      "2 MVE630",
      "3 TMV137",
      "3 MVE630",
    ]);

    const ragged = `<table><tr><th>Datum</th><th rowspan="3">X</th></tr><tr></tr><tr>${cell(1, "tenta")}</tr></table>`;
    expect(linksOfText(ragged, "Tentor", SITE).map((l) => l.column)).toEqual(["Datum"]);

    const wide = `<table><tr><th>Datum</th><th colspan="2">TMV137</th><th colspan="2">MVE630</th></tr>
      <tr><td>Januari 2025</td>${cell(1, "Tentamen")}<td></td>${cell(2, "Tentamen")}<td></td></tr></table>`;
    const tall = `<table><tr><th>År</th><th>Dag</th><th>TMV137</th><th>MVE630</th></tr>
      <tr><td rowspan="2">2025</td><td>2025-01-17</td><td></td><td></td></tr><tr><td>2025-08-21</td>${cell(1, "Tentamen")}${cell(2, "Tentamen")}</tr></table>`;
    for (const html of [wide, tall]) {
      expect(fromHtml(html, "TMV137/MVE630").map((f) => `${idOf(f.url)} ${f.code}`)).toEqual(["1 TMV137", "2 MVE630"]);
    }

    const shared = `<p>Tentamen 2025-01-17, tes för <a title="tes1.pdf" href="/courses/1/files/1">TMV137</a>, tes för
      <a title="tes2.pdf" href="/courses/1/files/2">MVE630</a> och <a title="c.pdf" href="/courses/1/files/3">lösningar</a>.</p>
      <p><a title="tmv137_tenta_240112.pdf" href="/courses/1/files/4">tenta</a></p>`;
    expect(fromHtml(shared, "TMV137/MVE630").map((f) => `${idOf(f.url)} ${f.code}`)).toEqual([
      "1 TMV137",
      "2 MVE630",
      "3 TMV137",
      "3 MVE630",
      "4 TMV137",
      "4 MVE630",
    ]);
  });

  it("disambiguates six-digit dates from duplicate links, sibling files and course creation year", () => {
    const dupLinks = ["", "Januari 2016"].map((text) => ({ url: fileUrl(1), names: ["tenta050116.pdf", text], context: "", line: "" }));
    expect(new Set(examFilesOf(dupLinks, course).map((f) => f.date))).toEqual(new Set(["2016-01-05"]));
    expect(datesOf(["tenta171220.pdf"])).toEqual(["2017-12-20"]);
    expect(datesOf(["tenta_fints_260105.pdf", "tenta_fints_250607.pdf"], "2024-09-24T00:00:00Z")).toEqual(["2026-01-05", "2025-06-07"]);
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

const access = (url: string) =>
  Promise.resolve(url === "locked" ? ("login" as const) : url === "gone" ? ("gone" as const) : ("open" as const));

describe("papersWithAccess", () => {
  it("prefers open copies over login-gated copies, drops gone files, and drops coarser dates", async () => {
    const files = [file("MVE575", "locked"), file("MVE575", "older"), file("MVE335", "locked"), file("MVE090", "gone")];
    const papers = await papersWithAccess(files, access);
    expect(papers.map(({ code, paper, needsLogin }) => [code, paper, needsLogin])).toEqual([
      ["MVE575", "older", undefined],
      ["MVE335", "locked", ["paper"]],
    ]);

    const split = [{ ...file("MVE575", "locked"), hasSolution: true }, file("MVE575", "open")];
    expect(await papersWithAccess(split, access)).toMatchObject([{ paper: "open", solution: "locked", needsLogin: ["solution"] }]);

    const both = { ...file("MVE090", "ht11a"), hasSolution: true };
    const dated = await papersWithAccess(
      [
        { ...both, date: "2011" },
        { ...both, date: "2011-10" },
      ],
      () => Promise.resolve("open"),
    );
    expect(dated.map(({ date }) => date)).toEqual(["2011-10"]);
  });
});

describe("sharedCoursesOf", () => {
  it("maps shared Gothenburg University courses to Chalmers codes", () => {
    const courses = [
      { id: 1, course_code: "MMG710 Autumn 26", name: "" },
      { id: 2, course_code: "MMA150 Spring 26", name: "" },
      { id: 3, course_code: "MMGF20/LGMA50/MVE765 V26", name: "" },
    ];
    expect(sharedCoursesOf(courses).map((c) => [c.id, c.course_code])).toEqual([
      [1, "TMA362"],
      [3, "MVE765"],
    ]);
  });
});
