/**
 * Reads the exams that teachers have in the courses on Canvas that they have opened to everyone. Each year's course
 * is a course of its own there. Its files are linked from its modules, its pages and its syllabus. No request is
 * signed in, so a course that is not open answers with an error and is left out.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText, FINAL_STATUSES, StatusError } from "./fetch-text.ts";
import { courseCodesIn, mentionsExams, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://canvas.chalmers.se";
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
const pageSchema = z.object({ title: z.string(), body: z.string().nullish() });

export interface FileLink {
  url: string;
  /** What the link says, and the name of the file when the link has it. */
  names: readonly string[];
  /** The words around the link, which say whether a file named only by a date is an exam. */
  context: string;
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };
const textOf = (html: string) =>
  html
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/&([\w#]+);/g, (entity, name: string) => ENTITIES[name] ?? entity)
    .replaceAll(/\s+/g, " ")
    .trim();
const attribute = (tag: string, name: string) => textOf(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "");

/** How much text before a link belongs to it. */
const CONTEXT_LENGTH = 200;
const LINK = /<a(\s[^>]*)>(.*?)<\/a>/gs;
const HEADING = /<(h\d|strong|summary)\b[^>]*>(.*?)<\/\1>/gs;
const CANVAS_FILE = /\/courses\/\d+\/files\/\d+/;
const CHALMERS_PDF = /^https?:\/\/([\w-]+\.)*chalmers\.se\/.*\.pdf$/i;

/** The address of the file that `href` opens, without the parts that only say how it was reached. */
function fileUrlOf(href: string): string | null {
  const url = URL.parse(href, BASE_URL);
  if (!url) return null;
  if (url.origin === BASE_URL) {
    const path = CANVAS_FILE.exec(url.pathname)?.[0];
    return path ? `${BASE_URL}${path}` : null;
  }
  return CHALMERS_PDF.test(url.href) ? url.href : null;
}

/** The files that text written in Canvas links to: a page with `title`, or a syllabus. */
export function linksOfText(html: string, title: string): FileLink[] {
  const headings = [...html.matchAll(HEADING)].map((match) => ({ end: match.index + match[0].length, text: textOf(match[2] ?? "") }));
  return [...html.matchAll(LINK)].flatMap((match) => {
    const [, tag = "", content = ""] = match;
    const url = fileUrlOf(attribute(tag, "href"));
    if (!url) return [];
    const heading = headings.findLast(({ end }) => end <= match.index)?.text ?? "";
    const before = textOf(html.slice(0, match.index)).slice(-CONTEXT_LENGTH);
    const names = url.startsWith(BASE_URL) ? [attribute(tag, "title"), textOf(content)] : [url.split("/").at(-1) ?? "", textOf(content)];
    return [{ url, names, context: `${title} ${heading} ${before}` }];
  });
}

const MODULE = /<div[^>]*\bclass="[^"]*\bcontext_module\b(?!_)[^"]*"[^>]*>/g;
const MODULE_ITEM = /<li\s+id="context_module_item_\d+".*?<a([^>]*)>/gs;

export interface ModuleItems {
  files: FileLink[];
  /** The pages about exams, each as the API names it by its id. */
  pages: string[];
}

/** What the page of a course's modules links to. */
export function itemsOfModules(html: string, courseId: number): ModuleItems {
  const modules = [...html.matchAll(MODULE)].map((match) => ({ start: match.index, name: attribute(match[0], "aria-label") }));
  const items: ModuleItems = { files: [], pages: [] };
  for (const match of html.matchAll(MODULE_ITEM)) {
    const [item, tag = ""] = match;
    const title = attribute(tag, "title");
    const context = modules.findLast(({ start }) => start < match.index)?.name ?? "";
    const file = /\bAttachment_(\d+)/.exec(item)?.[1];
    if (file) items.files.push({ url: `${BASE_URL}/courses/${courseId}/files/${file}`, names: [title], context });
    const page = /\bWikiPage_(\d+)/.exec(item)?.[1];
    if (page && mentionsExams(`${title} ${context}`)) items.pages.push(`page_id:${page}`);
  }
  return items;
}

/** A name such as "mve335_240821_svar.pdf", which only exams have. */
const BARE_NAME = /^([a-z]{3}\d{3}[-_ ]?)+\d{6,8}([-_ ]?(svar|l[öo]sn\w*|sol\w*|facit))?\.pdf$/i;

/** The exam files among `links`, for every course code that the course goes by or that a file's name mentions. */
export const examFilesOf = (links: readonly FileLink[], course: Pick<Course, "course_code" | "name">): LinkedFile[] =>
  links.flatMap(({ url, names, context }) => {
    const [name = "", ...rest] = [...new Set(names.filter(Boolean))];
    const base = name.replace(/\.\w+$/, "");
    // "Lösning" on a link and "MVE013_231023.pdf" on its file say more together than apart.
    const file = readFileName([base, ...rest].join(" ")) ?? readFileName(name) ?? rest.map(readFileName).find(Boolean);
    if (!file || !(BARE_NAME.test(name) || mentionsExams([...names, context].join(" ")))) return [];
    const codes = courseCodesIn([course.course_code, course.name, ...names].join(" "));
    return codes.map((code) => ({ ...file, code, url }));
  });

/** The text at `path`, or null when Canvas keeps it from visitors or no longer has it. */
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

async function openCourses(): Promise<Course[]> {
  const courses: Course[] = [];
  for (let page = 1; ; page++) {
    const listed = coursesSchema.parse(
      JSON.parse(await fetchText(`${BASE_URL}/api/v1/search/all_courses?public_only=true&per_page=${PER_PAGE}&page=${page}`)),
    );
    courses.push(...listed.map(({ course }) => course));
    if (listed.length === 0) return courses;
    await sleep(PAUSE_MS);
  }
}

async function linksOfCourse({ id, syllabus_body: syllabus }: Course): Promise<FileLink[]> {
  const links = linksOfText(syllabus ?? "", "");
  const pageIds = new Set<string>();
  const modules = await openText(`${BASE_URL}/courses/${id}/modules`);
  if (modules) {
    const { files, pages } = itemsOfModules(modules, id);
    links.push(...files);
    for (const page of pages) pageIds.add(page);
  }
  const list = await openText(`${BASE_URL}/api/v1/courses/${id}/pages?per_page=${PER_PAGE}`);
  for (const page of list ? pageListSchema.parse(JSON.parse(list)) : [])
    if (page.front_page || mentionsExams(page.title)) pageIds.add(`page_id:${page.page_id}`);
  for (const pageId of pageIds) {
    const page = await openText(`${BASE_URL}/api/v1/courses/${id}/pages/${pageId}`);
    if (page) {
      const { title, body } = pageSchema.parse(JSON.parse(page));
      links.push(...linksOfText(body ?? "", title));
    }
  }
  return links;
}

export const canvas: ExamSource = {
  name: "canvas",
  async fetchPapers(): Promise<Omit<SourcedPaper, "source">[]> {
    const files: LinkedFile[] = [];
    // Teachers copy their files to each new course, and the newest copy stays the longest.
    for (const course of (await openCourses()).toSorted((a, b) => b.id - a.id))
      files.push(...examFilesOf(await linksOfCourse(course), course));
    return pairFiles(files);
  },
};
