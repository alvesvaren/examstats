/**
 * Reads the exams that teachers have in the courses on Canvas that they have opened to everyone. Each year's course
 * is a course of its own there. Its files are linked from its modules, its pages and its syllabus. No request is
 * signed in, so a course that is not open answers with an error and is left out.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { mapConcurrent } from "../map-concurrent.ts";
import { paragraphsOf } from "../plain-text.ts";
import { fetchText, FINAL_STATUSES, isOpen, StatusError } from "./fetch-text.ts";
import {
  courseCodesIn,
  onlyDateIn,
  mentionsExams,
  isDocument,
  pairFiles,
  readFileName,
  YEAR_LENGTH,
  type LinkedFile,
} from "./file-name.ts";
import { readMost } from "./read-most.ts";
import type { ExamSource, OnLeftOut } from "./source.ts";

const CHALMERS_URL = "https://canvas.chalmers.se";
const GU_URL = "https://canvas.gu.se";
/** The courses that Chalmers shares with the University of Gothenburg, whose Canvas can have exams that ours lacks. */
const GU_COURSES: Readonly<Record<string, string>> = { LGMA50: "MVE765", MMG710: "TMA362", MSG811: "MVE635" };
/** Canvas has over a thousand open courses, read a few at a time. */
const CONCURRENCY = 3;
const PAUSE_MS = 400;
/** The most courses that the API lists on one page. */
const PER_PAGE = 100;

const courseSchema = z.object({
  id: z.number(),
  name: z.string().nullish(),
  course_code: z.string().nullish(),
  syllabus_body: z.string().nullish(),
});
type Course = z.infer<typeof courseSchema>;
const coursesSchema = z.array(z.object({ course: courseSchema }));
const pageListSchema = z.array(z.object({ page_id: z.number(), title: z.string(), front_page: z.boolean() }));
const pageSchema = z.object({ page_id: z.number(), title: z.string(), body: z.string().nullish() });

export interface FileLink {
  url: string;
  /** What the link says, and the name of the file when the link has it. */
  names: readonly string[];
  /** The words around the link, which say whether a file named only by a date is an exam. */
  context: string;
  /** What stands before the link on its own line or table row, which can hold the date of an exam. */
  line: string;
}

const textOf = (html: string) => paragraphsOf(html).join(" ");
const attribute = (tag: string, name: string) => textOf(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "");

/** How much text before a link belongs to it. */
const CONTEXT_LENGTH = 200;
const LINK = /<a(\s[^>]*)>(.*?)<\/a>/gs;
const LINE_START = /<(?:p|li|div|br|h\d|tr)\b/g;
const HEADING = /<(h\d|strong|summary)\b[^>]*>(.*?)<\/\1>/gs;
const CANVAS_FILE = /\/courses\/\d+\/files\/\d+/;
const CHALMERS_PDF = /^https?:\/\/([\w-]+\.)*chalmers\.se\/.*\.pdf$/i;

/** The address of the file that `href` opens, without the parts that only say how it was reached. */
function fileUrlOf(href: string, siteUrl: string): string | null {
  const url = URL.parse(href, siteUrl);
  if (!url) return null;
  if (url.origin === siteUrl) {
    const path = CANVAS_FILE.exec(url.pathname)?.[0];
    return path ? `${siteUrl}${path}` : null;
  }
  return CHALMERS_PDF.test(url.href) ? url.href : null;
}

/** The name of the file at `url`, with its spaces and letters instead of their codes when they read as such. */
function fileNameOf(url: string): string {
  const name = url.split("/").at(-1) ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** The text of the line or table row that ends where `html` ends. */
function lastLineOf(html: string): string {
  const row = html.lastIndexOf("<tr");
  const start = row > html.lastIndexOf("</tr") ? row : ([...html.matchAll(LINE_START)].at(-1)?.index ?? 0);
  return textOf(html.slice(start));
}

/** The files that text written in Canvas links to: a page with `title`, or a syllabus. */
export function linksOfText(html: string, title: string, siteUrl: string): FileLink[] {
  const headings = [...html.matchAll(HEADING)].map((match) => ({ end: match.index + match[0].length, text: textOf(match[2] ?? "") }));
  return [...html.matchAll(LINK)].flatMap((match) => {
    const [, tag = "", content = ""] = match;
    const url = fileUrlOf(attribute(tag, "href"), siteUrl);
    if (!url) return [];
    const heading = headings.findLast(({ end }) => end <= match.index)?.text ?? "";
    const before = html.slice(0, match.index);
    const names = url.startsWith(siteUrl) ? [attribute(tag, "title"), textOf(content)] : [fileNameOf(url), textOf(content)];
    return [{ url, names, context: `${title} ${heading} ${textOf(before).slice(-CONTEXT_LENGTH)}`, line: lastLineOf(before) }];
  });
}

/** Whether a page called `title` can have old exams. Teachers often list them in the course memo, the "kurs-PM". */
const canHaveExams = (title: string) => mentionsExams(title) || /(kurs|course)[- ]?pm/i.test(title);

const CANVAS_PAGE = /\/courses\/\d+\/pages\/([^/?#]+)/;

/** The pages that can have old exams among those that `html` links to, each as the API names it by its address. */
export const examPagesOfText = (html: string): string[] =>
  [...html.matchAll(LINK)].flatMap(([, tag = "", content = ""]) => {
    const slug = CANVAS_PAGE.exec(attribute(tag, "href"))?.[1];
    return slug && canHaveExams(`${slug} ${textOf(content)}`) ? [slug] : [];
  });

const MODULE = /<div[^>]*\bclass="[^"]*\bcontext_module\b(?!_)[^"]*"[^>]*>/g;
const MODULE_ITEM = /<li\s+id="context_module_item_\d+".*?<a([^>]*)>/gs;

export interface ModuleItems {
  files: FileLink[];
  /** The pages about exams, each as the API names it by its id. */
  pages: string[];
}

/** What the page of a course's modules links to. */
export function itemsOfModules(html: string, courseUrl: string): ModuleItems {
  const modules = [...html.matchAll(MODULE)].map((match) => ({ start: match.index, name: attribute(match[0], "aria-label") }));
  const items: ModuleItems = { files: [], pages: [] };
  for (const match of html.matchAll(MODULE_ITEM)) {
    const [item, tag = ""] = match;
    const title = attribute(tag, "title");
    const context = modules.findLast(({ start }) => start < match.index)?.name ?? "";
    const file = /\bAttachment_(\d+)/.exec(item)?.[1];
    if (file) items.files.push({ url: `${courseUrl}/files/${file}`, names: [title], context, line: "" });
    const page = /\bWikiPage_(\d+)/.exec(item)?.[1];
    if (page && canHaveExams(`${title} ${context}`)) items.pages.push(`page_id:${page}`);
  }
  return items;
}

/** What Canvas and teachers call a link whose line says what it is, as in "Tenta 2 juni 2023 med lösningar: pdf-fil". */
const SAYS_NOTHING = /^(länk|link|pdf|pdf-fil|fil|file|bilaga|här|here)?[.:]?$/i;

/** A name such as "mve335_240821_svar.pdf", which only exams have. */
const BARE_NAME = /^([a-z]{3}\d{3}[-_ ]?)+\d{6,8}([-_ ]?(svar|l[öo]sn\w*|sol\w*|facit))?\.pdf$/i;

/** The exam files among `links`, for every course code that the course goes by or that a file's name mentions. */
export const examFilesOf = (links: readonly FileLink[], course: Pick<Course, "course_code" | "name">): LinkedFile[] =>
  links.flatMap(({ url, names: given, context, line }) => {
    const telling = given.filter((name) => !SAYS_NOTHING.test(name));
    const names = telling.length > 0 ? telling : [line];
    const unique = [...new Set(names)];
    const [name = ""] = unique;
    if (!isDocument(name)) return [];
    const dateOfLine = onlyDateIn(line);
    // "Lösning" on a link and "MVE013_231023.pdf" on its file say more together than apart, and "2023-04-26: exam,
    // solutions" has its date before the links.
    const file = readFileName(...unique) ?? readFileName(...unique, dateOfLine ?? "");
    // A link such as "Series solutions" on a line with a year is seldom of an exam.
    const isVague = file?.date.length === YEAR_LENGTH && !mentionsExams([...names, line].join(" "));
    if (!file || isVague || !(BARE_NAME.test(name) || mentionsExams([...names, context].join(" ")))) return [];
    // "Tenta 2018 - November.pdf" can stand on a line with its day, and "tenta_201011.pdf" on one with its month.
    const { date, otherDate } = file;
    const dated = { ...file };
    if (dateOfLine?.startsWith(date)) dated.date = dateOfLine;
    else if (otherDate && dateOfLine && dateOfLine.length > YEAR_LENGTH && otherDate.startsWith(dateOfLine)) dated.date = otherDate;
    const codes = courseCodesIn([course.course_code, course.name, ...names].join(" "));
    return codes.map((code) => ({ ...dated, code, url }));
  });

/** The text at `url`, or null when Canvas keeps it from visitors or no longer has it. */
async function openText(url: string): Promise<string | null> {
  try {
    return await fetchText(url);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause instanceof StatusError && FINAL_STATUSES.includes(cause.status)) return null;
    throw error;
  } finally {
    await sleep(PAUSE_MS);
  }
}

async function openCourses(siteUrl: string): Promise<Course[]> {
  const courses: Course[] = [];
  for (let page = 1; ; page++) {
    const listed = coursesSchema.parse(
      JSON.parse(await fetchText(`${siteUrl}/api/v1/search/all_courses?public_only=true&per_page=${PER_PAGE}&page=${page}`)),
    );
    courses.push(...listed.map(({ course }) => course));
    if (listed.length === 0) return courses;
    await sleep(PAUSE_MS);
  }
}

async function linksOfCourse({ id, syllabus_body: syllabus }: Course, siteUrl: string): Promise<FileLink[]> {
  const links = linksOfText(syllabus ?? "", "", siteUrl);
  const pageIds = new Set(examPagesOfText(syllabus ?? ""));
  const modules = await openText(`${siteUrl}/courses/${id}/modules`);
  if (modules) {
    const { files, pages } = itemsOfModules(modules, `${siteUrl}/courses/${id}`);
    links.push(...files);
    for (const page of pages) pageIds.add(page);
  }
  const list = await openText(`${siteUrl}/api/v1/courses/${id}/pages?per_page=${PER_PAGE}`);
  for (const page of list ? pageListSchema.parse(JSON.parse(list)) : [])
    if (page.front_page || canHaveExams(page.title)) pageIds.add(`page_id:${page.page_id}`);
  const read = new Set<number>();
  // A set goes on to what is added while it is read, so a page about exams can lead to another.
  for (const pageId of pageIds) {
    const page = await openText(`${siteUrl}/api/v1/courses/${id}/pages/${pageId}`);
    if (!page) continue;
    const { page_id, title, body } = pageSchema.parse(JSON.parse(page));
    if (read.has(page_id)) continue;
    read.add(page_id);
    links.push(...linksOfText(body ?? "", title, siteUrl));
    for (const linked of examPagesOfText(body ?? "")) pageIds.add(linked);
  }
  return links;
}

/**
 * The papers in `files` that `check` can open. A teacher can lock a module that is still listed, and an older course can
 * have the same exam open, so a locked file makes way for the next one.
 */
export async function openPapersOf(files: readonly LinkedFile[], check: (url: string) => Promise<boolean>) {
  const open = new Map<string, boolean>();
  for (;;) {
    const papers = pairFiles(files.filter(({ url }) => open.get(url) !== false));
    const links = new Set(papers.flatMap(({ paper, solution }) => [paper, solution]));
    const unchecked = [...links].flatMap((url) => (url !== null && !open.has(url) ? [url] : []));
    if (unchecked.length === 0) return papers;
    await mapConcurrent(unchecked, CONCURRENCY, async (url) => open.set(url, await check(url)));
  }
}

async function papersOfCourses(courses: readonly Course[], siteUrl: string, onLeftOut: OnLeftOut) {
  // Teachers copy their files to each new course, and the newest copy stays the longest.
  const newestFirst = courses.toSorted((a, b) => b.id - a.id);
  const files = await readMost(newestFirst, CONCURRENCY, onLeftOut, async (course) =>
    examFilesOf(await linksOfCourse(course, siteUrl), course),
  );
  return openPapersOf(files.flat(), async (url) => {
    const opens = await isOpen(url);
    await sleep(PAUSE_MS);
    return opens;
  });
}

export const canvas: ExamSource = {
  name: "canvas",
  fetchPapers: async (onLeftOut) => papersOfCourses(await openCourses(CHALMERS_URL), CHALMERS_URL, onLeftOut),
};

/** The shared courses among `courses`, each with the code that Chalmers has for it. */
export const sharedCoursesOf = (courses: readonly Course[]): Course[] =>
  courses.flatMap((course) => {
    const codes = Object.entries(GU_COURSES).flatMap(([gu, chalmers]) => (course.course_code?.includes(gu) ? [chalmers] : []));
    return codes.length > 0 ? [{ ...course, course_code: codes.join(" ") }] : [];
  });

export const guCanvas: ExamSource = {
  name: "gu-canvas",
  fetchPapers: async (onLeftOut) => papersOfCourses(sharedCoursesOf(await openCourses(GU_URL)), GU_URL, onLeftOut),
};
