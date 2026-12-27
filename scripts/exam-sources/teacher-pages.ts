/** Reads the pages about their own courses that teachers of physics and mathematics have on the servers of their departments. */
import { setTimeout as sleep } from "node:timers/promises";
import { accessTo, fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { examFilesOf, linksOfText, papersWithAccess } from "./page-links.ts";
import type { ExamSource } from "./source.ts";

const CONCURRENCY = 2;
const PAUSE_MS = 250;

const pagesAt = (folder: string, pages: readonly (readonly [code: string, year: number, page: string])[]) =>
  pages.map(([code, year, page]) => ({ code, year, page: `${folder}${page}` }));

/** Each page with its course and the last year that it was in use, which tells the years of its exams from their days. */
const PAGES = [
  ...pagesAt("https://fy.chalmers.se/~tfemc/", [
    ["FFM521", 2021, "Mekanik2/"],
    ["FFM521", 2020, "Mekanik2/material.html"],
    ["FFM232", 2014, "Vektorfalt/material.html"],
    ["FFM520", 2008, "MekanikF/2/"],
  ]),
  ...pagesAt("https://fy.chalmers.se/~stigake/", [
    ["FFY143", 2017, "E%20Fysik%202%20FFY143.html"],
    ["FFY142", 2006, "Fysik%20del%202%20E2.html"],
    ["FFY142", 2003, "gamla%20E%20del2%20tentor/gamla%20E-tentor.html"],
    ["FFY401", 2016, "Fysik%20for%20K%202003.html"],
    ["FFY401", 2016, "Gamla%20tentor%20fysik%20K.html"],
  ]),
  ...pagesAt("https://fy.chalmers.se/~faldt/", [
    ["TIF190", 2014, "TIF190%20fysikI1%20lp%204%202009.html"],
    ["TIF085", 2013, "Fysik%20D2%20%28PM%29.html"],
    ["TIF220", 2013, "tif190%20ht%2009.htm"],
    ["TIF220", 2011, "tif220%202011%20gamla%20tentor.html"],
    ["TIF085", 2010, "tif085%202010%20gamla%20tentor.htm"],
    ["FFY612", 2011, "I2%202006.html"],
    ["FFY625", 2010, "ffy%20625.html"],
    ["FFY141", 2013, "KursPM%20E2%20ht%2003.htm"],
  ]),
  ...pagesAt("https://fy.chalmers.se/~f6amh/", [["FFM332", 2006, "FFM332vt06.html"]]),
  ...pagesAt("https://www.math.chalmers.se/~hegarty/", [
    ["TMV140", 2009, "tmv140_vt10.html"],
    ["TMV140", 2008, "tmv140_vt09.html"],
    ["TMV140", 2007, "tmv140_vt08.html"],
    ["TMV140", 2006, "tmv140_vt07.html"],
    ["TMA235", 2009, "tma235_ht09.html"],
    ["TMV120", 2008, "tmv120_ht08.html"],
    ["TMV120", 2007, "tmv120_ht07.html"],
    ["TMV120", 2006, "tmv120_ht06.html"],
  ]),
  ...pagesAt("https://www.math.chalmers.se/~mohammad/teaching/", [["TMA682", 2006, "0607/TMA682/diary_0607.html"]]),
];

export const teacherPages: ExamSource = {
  name: "teacher-pages",
  async fetchPapers(onLeftOut) {
    const papers = await readMost(PAGES, CONCURRENCY, onLeftOut, async ({ code, year, page }) => {
      const html = await fetchText(page);
      await sleep(PAUSE_MS);
      const files = examFilesOf(linksOfText(html, "", page), { course_code: code, name: "", created_at: `${year}-08-01T00:00:00Z`, page });
      // A page can link to a file twice, and one of the links can say less of its date.
      return files.filter(
        (file) => !files.some(({ url, date }) => url === file.url && file.date && date !== file.date && date?.startsWith(file.date)),
      );
    });
    return papersWithAccess(papers.flat(), async (url) => {
      const access = await accessTo(url);
      await sleep(PAUSE_MS);
      return access;
    });
  },
};
