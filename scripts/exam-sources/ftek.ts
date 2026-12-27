/**
 * Reads Veckobladeriet on ftek.se, where Fysikteknologsektionen keeps old exams of the courses its students take. The
 * course index links to a page per course, and each page lists files in folders such as "Tentor" and "Duggor". A file is
 * named by its date and what it holds: "mek2_2010-05-25_TL.pdf" is an exam (T) with solutions (L).
 */
import { setTimeout as sleep } from "node:timers/promises";
import type { RealKind, SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { decodeHtml } from "../plain-text.ts";
import { knownDate, pairFiles, readMockName, type LinkedMock } from "./file-name.ts";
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

/** What a mock holds, after its name and year: "momm_2012_exempeltenta_TL.pdf" and "regler_2022_TL(exempeltenta).pdf". */
const MOCK_CONTENT = /_(T|D)?(L|S)?S?(?=\(|$)/i;

export const coursePagesOf = (index: string) => [...new Set([...index.matchAll(COURSE_LINK)].map(([, code]) => code!))];

interface CourseFile {
  code: string;
  date: string;
  kind: RealKind;
  url: string;
  hasPaper: boolean;
  /** Solutions (L) or only the answers (S). */
  hasSolution: boolean;
}

const isPaper = ([, , , path = ""]: RegExpExecArray) => PAPER_FOLDER.test(path) && !FOREIGN_FOLDER.test(path);
const urlOf = (href: string) => new URL(decodeHtml(href), BASE_URL).href;

/** The mock that a file is. Its name can have a day too, but no exam was given on it. */
function toMock([, href = "", code = "", path = ""]: RegExpExecArray): LinkedMock[] {
  const name = path.split("/").at(-1) ?? "";
  const mock = readMockName([name.replace(MOCK_CONTENT, "")]);
  if (!mock) return [];
  const [, paper, solution] = MOCK_CONTENT.exec(name) ?? [];
  const content = paper || solution ? { hasPaper: Boolean(paper), hasSolution: Boolean(solution) } : {};
  return [{ ...mock, ...content, code: code.toUpperCase(), url: urlOf(href), page: "" }];
}

function toFile([, href = "", code = "", path = ""]: RegExpExecArray): CourseFile[] {
  const name = NAME.exec(path);
  if (!name) return [];
  const [, year, month, day, quiz, paper, solution] = name;
  return [
    {
      code: code.toUpperCase(),
      date: knownDate(year!, month, day),
      kind: quiz || paper?.toUpperCase() === "D" || /(^|\/)dugg/i.test(path) ? "quiz" : "exam",
      url: urlOf(href),
      hasPaper: Boolean(paper) || !solution,
      hasSolution: Boolean(solution),
    },
  ];
}

/**
 * The papers a course page links to. Solutions in a file of their own go with the paper of the same day, and a file
 * without a date in its name is left out, unless the name says that it is a mock exam.
 */
export function papersOfPage(html: string): Omit<SourcedPaper, "source">[] {
  // A page can list the same folder twice.
  const listed = [...new Map([...html.matchAll(FILE)].filter(isPaper).map((match) => [match[1], match])).values()];
  const { mocks = [], others = [] } = Object.groupBy(listed, (match) => (toMock(match).length > 0 ? "mocks" : "others"));
  const files = others.flatMap(toFile);
  const solutions = files.filter((file) => !file.hasPaper);
  const exams = files
    .filter((file) => file.hasPaper)
    .map(({ code, date, kind, url, hasSolution }) => {
      const separate = solutions.find((s) => s.date === date && s.kind === kind);
      return { code, date, kind, paper: url, solution: hasSolution ? url : (separate?.url ?? null) };
    });
  return [...exams, ...pairFiles(mocks.flatMap(toMock))];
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
