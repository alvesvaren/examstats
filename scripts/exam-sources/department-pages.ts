/** Reads pre-Canvas department course pages (mathematics and computer science), ignoring raw directory listings. */
import { accessTo, fetchText, openText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { textOf } from "../plain-text.ts";
import type { LinkedFile } from "./file-name.ts";
import { attribute, canHaveExams, examFilesOf, LINK, linksOfText, papersWithAccess, withoutComments, type FileLink } from "./page-links.ts";
import type { ExamSource, OnLeftOut } from "./source.ts";

const MATHEMATICS_URL = "https://utb.math.chalmers.se";
const COMPUTER_SCIENCE_URL = "https://www.cse.chalmers.se/edu/year/";
const ON_GITHUB = ["DAT150", "DAT151"];
const CONCURRENCY = 3;
const PAUSE_MS = 250;

const COURSE_FOLDER = /href="(([a-z]{3}\d{3})[^/"]*)\/"/gi;
const IS_LISTING = /<title>\s*Index of/i;

/** Frames and exam-related HTML subpages under `folder` linked from `page`. */
export function pagesOf(page: string, url: string, folder: string): string[] {
  const html = withoutComments(page);
  const frames = [...html.matchAll(/<i?frame\b[^>]*>/gi)].map(([tag]) => attribute(tag, "src"));
  const linked = [...html.matchAll(LINK)].flatMap(([, tag = "", content = ""]) => {
    const href = attribute(tag, "href");
    return canHaveExams(`${href} ${textOf(content)}`) ? [href] : [];
  });
  const moved = /<meta\b[^>]*http-equiv="?refresh/i.test(html) ? ["OldExams/OldExams.html"] : [];
  return [...frames, ...linked, ...moved].flatMap((href) => {
    const target = URL.parse(href, url);
    if (!target) return [];
    target.hash = "";
    target.search = "";
    target.protocol = "https:";
    if (target.host === "www.math.chalmers.se") target.host = "utb.math.chalmers.se";
    return target.href.startsWith(folder) && /(\/|\.html?)$/i.test(target.pathname) ? [target.href] : [];
  });
}

async function filesOfYear({ code, year, folder }: { code: string; year: number; folder: string }): Promise<LinkedFile[]> {
  const pages = new Set([folder]);
  const links: FileLink[] = [];
  for (const page of pages) {
    const html = (await openText(page, PAUSE_MS)) ?? "";
    if (!IS_LISTING.test(html)) links.push(...linksOfText(html, textOf(/<title>(.*?)<\/title>/is.exec(html)?.[1] ?? ""), page));
    for (const linked of pagesOf(html, page, folder)) pages.add(linked);
  }
  return examFilesOf(links, { course_code: code, name: "", created_at: `${year}-08-01T00:00:00Z` });
}

const coursesIn = (listing: string, index: string) =>
  [...listing.matchAll(COURSE_FOLDER)].map(([, name = "", code = ""]) => ({ code: code.toUpperCase(), folder: `${index}${name}/` }));

const departmentSource = (
  name: string,
  yearsOf: (onLeftOut: OnLeftOut) => Promise<{ code: string; year: number; folder: string }[]>,
): ExamSource => ({
  name,
  async fetchPapers(onLeftOut) {
    const newestFirst = (await yearsOf(onLeftOut)).toSorted((a, b) => b.year - a.year);
    if (!newestFirst.length) throw new Error(`No courses at ${name}`);
    const files = await readMost(newestFirst, CONCURRENCY, onLeftOut, filesOfYear);
    return papersWithAccess(files.flat(), (url) => accessTo(url, PAUSE_MS), CONCURRENCY);
  },
});

export const mathematics = departmentSource("mathematics", async (onLeftOut) => {
  const indexes = ["Math", "Stat"].map((s) => `${MATHEMATICS_URL}/${s}/Grundutb/CTH/`);
  const courses = (await Promise.all(indexes.map(async (index) => coursesIn(await fetchText(index), index)))).flat();
  return (
    await readMost(courses, CONCURRENCY, onLeftOut, async ({ code, folder }) =>
      [...((await openText(folder, PAUSE_MS)) ?? "").matchAll(/href="((\d\d)\d\d)\/?"/g)].map(([, name = "", start]) => ({
        code,
        year: 2000 + Number(start),
        folder: `${folder}${name}/`,
      })),
    )
  ).flat();
});

export const computerScience = departmentSource("computer-science", async (onLeftOut) => {
  const years = [...(await fetchText(COMPUTER_SCIENCE_URL)).matchAll(/href="(20\d\d)\/"/g)].map(([, year = ""]) => year);
  return (
    await readMost(years, CONCURRENCY, onLeftOut, async (year) => {
      const index = `${COMPUTER_SCIENCE_URL}${year}/course/`;
      return coursesIn((await openText(index, PAUSE_MS)) ?? "", index)
        .filter(({ code }) => !ON_GITHUB.includes(code))
        .map((c) => ({ ...c, year: Number(year) }));
    })
  ).flat();
});
