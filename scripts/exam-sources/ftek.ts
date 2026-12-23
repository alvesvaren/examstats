/**
 * Reads Veckobladeriet on ftek.se, where Fysikteknologsektionen keeps old exams of the courses its students take. The
 * course index links to a page per course, and each page lists files in folders such as "Tentor" and "Duggor". A file is
 * named by its date and what it holds: "mek2_2010-05-25_TL.pdf" is an exam (T) with solutions (L).
 */
import { setTimeout as sleep } from "node:timers/promises";
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "./fetch-text.ts";
import { knownDate } from "./file-name.ts";
import { readMost } from "./read-most.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://ftek.se";
/** The site answers 503 for a while when it gets requests faster than this. */
const PAUSE_MS = 1500;

const COURSE_LINK = /href=["']https:\/\/ftek\.se\/kurs\/([a-z]{3}\d{3}(?:-\d)?)\/?["']/g;
/** A link to a file of a course: its address, the course code and the path below the course. */
const FILE = /href='([^']*\/vbl-documents\/([^/']+)\/([^']+)\.pdf)'/g;
const PAPER_FOLDER = /^(.*\/)?(tent|dugg|omtent|exams)[^/]*\//i;
/** Exams of other universities, which some courses keep to practise on. */
const FOREIGN_FOLDER = /KTH/;
/**
 * The date, exact or with only its month or year, and what the file holds at the end of a name. Without a code, the file
 * is taken as a paper, since it lies in a folder of them.
 */
const NAME =
  /[_ ](\d{4})(?:[-_]?(0[1-9]|1[0-2]|xx))?(?:[-_]?(0[1-9]|[12]\d|3[01]|\d|xx))?(?:[-_](dugga))?(?:[-_ ]+(T|D)?(L|S)?S?\d?)?(?:\.pdf)?$/i;

export const coursePagesOf = (index: string) => [...new Set([...index.matchAll(COURSE_LINK)].map(([, code]) => code!))];

interface CourseFile {
  code: string;
  date: string;
  kind: SourcedPaper["kind"];
  url: string;
  hasPaper: boolean;
  /** Solutions (L) or only the answers (S). */
  hasSolution: boolean;
}

function toFile([, href = "", code = "", path = ""]: RegExpExecArray): CourseFile[] {
  const name = NAME.exec(path);
  if (!name || !PAPER_FOLDER.test(path) || FOREIGN_FOLDER.test(path)) return [];
  const [, year, month, day, quiz, paper, solution] = name;
  return [
    {
      code: code.toUpperCase(),
      date: knownDate(year!, month, day?.padStart(2, "0")),
      kind: quiz || paper?.toUpperCase() === "D" || /(^|\/)dugg/i.test(path) ? "quiz" : "exam",
      url: new URL(href.replaceAll("&amp;", "&").replaceAll("&#039;", "'"), BASE_URL).href,
      hasPaper: Boolean(paper) || !solution,
      hasSolution: Boolean(solution),
    },
  ];
}

/**
 * The papers a course page links to. Solutions in a file of their own go with the paper of the same day, and a file
 * without a date in its name, such as an example exam, is left out.
 */
export function papersOfPage(html: string): Omit<SourcedPaper, "source">[] {
  // A page can list the same folder twice.
  const files = [...new Map([...html.matchAll(FILE)].flatMap(toFile).map((file) => [file.url, file])).values()];
  const solutions = files.filter((file) => !file.hasPaper);
  return files
    .filter((file) => file.hasPaper)
    .map(({ code, date, kind, url, hasSolution }) => {
      const separate = solutions.find((s) => s.date === date && s.kind === kind);
      return { code, date, kind, paper: url, solution: hasSolution ? url : (separate?.url ?? null) };
    });
}

export const ftek: ExamSource = {
  name: "ftek",
  async fetchPapers(onLeftOut) {
    const pages = coursePagesOf(await fetchText(`${BASE_URL}/kurser/`));
    const papers = await readMost(pages, 1, onLeftOut, async (page) => {
      await sleep(PAUSE_MS);
      return papersOfPage(await fetchText(`${BASE_URL}/kurs/${page}/`));
    });
    return papers.flat();
  },
};
