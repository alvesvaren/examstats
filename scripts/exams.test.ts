import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SourcedPaper } from "../src/domain/exam-papers.ts";
import { courseCodesOf, papersOfPage } from "./exam-sources/chalmerstenta.ts";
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
    const combined = papers.find((p) => p.paper.endsWith("-inkluderat.pdf"))!;
    expect(combined.solution).toBe(combined.paper);
  });

  it("keeps what is known of a date with question marks", () => {
    expect(papers.find((p) => p.paper === file("201904xx-tenta"))).toMatchObject({ date: "2019-04" });
    expect(["2005-??-?2", "????-10-22"].map((date) => papersOfPage(pageWithDate(date), "A")[0]!.date)).toEqual(["2005", null]);
  });

  it("throws on a page or a row that no longer reads as expected", () => {
    expect(() => papersOfPage("<h1>Moved</h1>", "DAT038")).toThrow("DAT038: no table of exams");
    const row = "<tr><td>Datum</td></tr><tr><td>2019-01-15</td><td>Tenta</td><td>Borttagen</td><td>[Saknas]</td></tr>";
    expect(() => papersOfPage(row, "DAT038")).toThrow("DAT038: cannot read the row");
  });
});

describe("refreshPapers", () => {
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
