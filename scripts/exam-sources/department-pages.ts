/**
 * Reads the course pages that two departments had before Canvas, on servers of their own. Each year of a course has a
 * folder, such as "Math/Grundutb/CTH/lma019/1819/" or "edu/year/2018/course/TDA384_LP1/". The folders are open and also
 * hold drafts, so only the files that a page links to count.
 */
import { setTimeout as sleep } from "node:timers/promises";
import {
  attribute,
  canHaveExams,
  examFilesOf,
  LINK,
  linksOfText,
  papersWithAccess,
  textOf,
  withoutComments,
  type FileLink,
} from "./canvas.ts";
import { fetchText, FINAL_STATUSES, accessTo, StatusError } from "./fetch-text.ts";
import type { LinkedFile } from "./file-name.ts";
import { readMost } from "./read-most.ts";
import type { ExamSource, OnLeftOut } from "./source.ts";

const MATHEMATICS_URL = "https://utb.math.chalmers.se";
const COMPUTER_SCIENCE_URL = "https://www.cse.chalmers.se/edu/year/";
/** The teachers of these keep the same files on GitHub, with the month of each exam. */
const ON_GITHUB = ["DAT150", "DAT151"];
const CONCURRENCY = 3;
const PAUSE_MS = 250;

/** Some courses have a folder for each class, such as "lma164a". */
const COURSE_FOLDER = /href="(([a-z]{3}\d{3})[^/"]*)\/"/gi;
const ACADEMIC_YEAR_FOLDER = /href="((\d\d)\d\d)\/?"/g;
const YEAR_FOLDER = /href="(20\d\d)\/"/g;
const FRAME = /<i?frame\b[^>]*>/gi;
const SENDS_ON = /<meta\b[^>]*http-equiv="?refresh/i;
const IS_LISTING = /<title>\s*Index of/i;
const HTML_PAGE = /(\/|\.html?)$/i;

async function openText(url: string): Promise<string> {
  try {
    return await fetchText(url);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause instanceof StatusError && FINAL_STATUSES.includes(cause.status)) return "";
    throw error;
  } finally {
    await sleep(PAUSE_MS);
  }
}

/** The pages below `folder` that the page at `url` shows in its frames, or that it links to and that can have exams. */
export function pagesOf(page: string, url: string, folder: string): string[] {
  const html = withoutComments(page);
  const frames = [...html.matchAll(FRAME)].map(([tag]) => attribute(tag, "src"));
  const linked = [...html.matchAll(LINK)].flatMap(([, tag = "", content = ""]) => {
    const href = attribute(tag, "href");
    return canHaveExams(`${href} ${textOf(content)}`) ? [href] : [];
  });
  // A course that moved to Canvas can still have its page of old exams, which the page that sends visitors on does not link to.
  const moved = SENDS_ON.test(html) ? ["OldExams/OldExams.html"] : [];
  return [...frames, ...linked, ...moved].flatMap((href) => {
    const target = URL.parse(href, url);
    if (!target) return [];
    target.hash = "";
    target.search = "";
    target.protocol = "https:";
    if (target.host === "www.math.chalmers.se") target.host = "utb.math.chalmers.se";
    return target.href.startsWith(folder) && HTML_PAGE.test(target.pathname) ? [target.href] : [];
  });
}

interface CourseYear {
  code: string;
  year: number;
  folder: string;
}

async function filesOfYear({ code, year, folder }: CourseYear): Promise<LinkedFile[]> {
  const pages = new Set([folder]);
  const links: FileLink[] = [];
  // A set goes on to what is added while it is read.
  for (const page of pages) {
    const html = await openText(page);
    if (!IS_LISTING.test(html)) links.push(...linksOfText(html, textOf(/<title>(.*?)<\/title>/is.exec(html)?.[1] ?? ""), page));
    for (const linked of pagesOf(html, page, folder)) pages.add(linked);
  }
  return examFilesOf(links, { course_code: code, name: "", created_at: `${year}-08-01T00:00:00Z` });
}

const coursesIn = (listing: string, index: string) =>
  [...listing.matchAll(COURSE_FOLDER)].map(([, name = "", code = ""]) => ({ code: code.toUpperCase(), folder: `${index}${name}/` }));

async function mathematicsYears(onLeftOut: OnLeftOut): Promise<CourseYear[]> {
  const indexes = ["Math", "Stat"].map((subject) => `${MATHEMATICS_URL}/${subject}/Grundutb/CTH/`);
  const courses = await Promise.all(indexes.map(async (index) => coursesIn(await fetchText(index), index)));
  const years = await readMost(courses.flat(), CONCURRENCY, onLeftOut, async ({ code, folder }) =>
    [...(await openText(folder)).matchAll(ACADEMIC_YEAR_FOLDER)].map(([, name = "", start]) => ({
      code,
      year: 2000 + Number(start),
      folder: `${folder}${name}/`,
    })),
  );
  return years.flat();
}

async function computerScienceYears(onLeftOut: OnLeftOut): Promise<CourseYear[]> {
  const years = [...(await fetchText(COMPUTER_SCIENCE_URL)).matchAll(YEAR_FOLDER)].map(([, year = ""]) => year);
  const courses = await readMost(years, CONCURRENCY, onLeftOut, async (year) => {
    const index = `${COMPUTER_SCIENCE_URL}${year}/course/`;
    return coursesIn(await openText(index), index)
      .filter(({ code }) => !ON_GITHUB.includes(code))
      .map((course) => ({ ...course, year: Number(year) }));
  });
  return courses.flat();
}

/** The source of a department whose courses `yearsOf` lists. */
const departmentSource = (name: string, yearsOf: (onLeftOut: OnLeftOut) => Promise<CourseYear[]>): ExamSource => ({
  name,
  async fetchPapers(onLeftOut) {
    const newestFirst = (await yearsOf(onLeftOut)).toSorted((a, b) => b.year - a.year);
    if (newestFirst.length === 0) throw new Error(`No courses at ${name}`);
    const files = await readMost(newestFirst, CONCURRENCY, onLeftOut, filesOfYear);
    return papersWithAccess(files.flat(), async (url) => {
      const access = await accessTo(url);
      await sleep(PAUSE_MS);
      return access;
    });
  },
});

export const mathematics = departmentSource("mathematics", mathematicsYears);
export const computerScience = departmentSource("computer-science", computerScienceYears);
