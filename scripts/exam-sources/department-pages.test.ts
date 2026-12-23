import { describe, expect, it } from "vitest";
import { pagesOf } from "./department-pages.ts";

const FOLDER = "https://utb.math.chalmers.se/Math/Grundutb/CTH/tma671/1718/";

describe("pagesOf", () => {
  it("follows the frames of a page and its links about exams", () => {
    const html = `<frame src="main.html" name="mainFrame"><a href="OldExams/OldExams.html">Old exams</a>
      <a href="labs.html">Labs</a> <a href="gamla.html#top">Gamla tentor</a> <a href="tenta/tenta_okt18.pdf">Tenta</a>`;
    expect(pagesOf(html, FOLDER, FOLDER)).toEqual(["main.html", "OldExams/OldExams.html", "gamla.html"].map((page) => FOLDER + page));
  });

  it("asks for the old exams of a course whose page sends visitors on to Canvas", () => {
    const html = `<meta HTTP-EQUIV="REFRESH" content="0; url=https://canvas.chalmers.se/courses/16128">`;
    expect(pagesOf(html, FOLDER, FOLDER)).toEqual([`${FOLDER}OldExams/OldExams.html`]);
  });

  it("stays in the folder of the course and year, whichever name of the server a link has", () => {
    const html = `<a href="../1617/tentor.html">Tentor</a> <a href="https://a.example/exams.html">Exams</a>
      <a href="http://www.math.chalmers.se/Math/Grundutb/CTH/tma671/1718/tentor.html">Tentor</a>`;
    expect(pagesOf(html, `${FOLDER}main.html`, FOLDER)).toEqual([`${FOLDER}tentor.html`]);
  });
});
