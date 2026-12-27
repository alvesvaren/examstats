/**
 * Reads the exams that teachers have in the courses on Canvas that they have opened to everyone. Each year's course
 * is a course of its own there. Its files are linked from its modules, its pages and its syllabus. No request is
 * signed in, so a course that is not open answers with an error and is left out.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { accessTo, fetchJson, openText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { textOf } from "../plain-text.ts";
import { attribute, canHaveExams, examFilesOf, LINK, linksOfText, papersWithAccess, type FileLink } from "./page-links.ts";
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
  created_at: z.iso.datetime().nullish(),
  syllabus_body: z.string().nullish(),
});
type Course = z.infer<typeof courseSchema>;
const coursesSchema = z.array(z.object({ course: courseSchema }));
const pageListSchema = z.array(z.object({ page_id: z.number(), title: z.string(), front_page: z.boolean() }));
const pageSchema = z.object({ page_id: z.number(), title: z.string(), body: z.string().nullish() });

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
    if (file) items.files.push({ url: `${courseUrl}/files/${file}`, names: [title], context, line: context });
    const page = /\bWikiPage_(\d+)/.exec(item)?.[1];
    if (page && canHaveExams(`${title} ${context}`)) items.pages.push(`page_id:${page}`);
  }
  return items;
}

async function openCourses(siteUrl: string): Promise<Course[]> {
  const courses: Course[] = [];
  for (let page = 1; ; page++) {
    const listed = await fetchJson(
      `${siteUrl}/api/v1/search/all_courses?public_only=true&per_page=${PER_PAGE}&page=${page}`,
      coursesSchema,
    );
    courses.push(...listed.map(({ course }) => course));
    if (listed.length === 0) return courses;
    await sleep(PAUSE_MS);
  }
}

async function linksOfCourse({ id, syllabus_body: syllabus }: Course, siteUrl: string): Promise<FileLink[]> {
  const links = linksOfText(syllabus ?? "", "", siteUrl);
  const pageIds = new Set(examPagesOfText(syllabus ?? ""));
  const modules = await openText(`${siteUrl}/courses/${id}/modules`, PAUSE_MS);
  if (modules) {
    const { files, pages } = itemsOfModules(modules, `${siteUrl}/courses/${id}`);
    links.push(...files);
    for (const page of pages) pageIds.add(page);
  }
  const list = await openText(`${siteUrl}/api/v1/courses/${id}/pages?per_page=${PER_PAGE}`, PAUSE_MS);
  for (const page of list ? pageListSchema.parse(JSON.parse(list)) : [])
    if (page.front_page || canHaveExams(page.title)) pageIds.add(`page_id:${page.page_id}`);
  const read = new Set<number>();
  // A set goes on to what is added while it is read, so a page about exams can lead to another.
  for (const pageId of pageIds) {
    const page = await openText(`${siteUrl}/api/v1/courses/${id}/pages/${pageId}`, PAUSE_MS);
    if (!page) continue;
    const { page_id, title, body } = pageSchema.parse(JSON.parse(page));
    if (read.has(page_id)) continue;
    read.add(page_id);
    links.push(...linksOfText(body ?? "", title, siteUrl));
    for (const linked of examPagesOfText(body ?? "")) pageIds.add(linked);
  }
  return links;
}

async function papersOfCourses(courses: readonly Course[], siteUrl: string, onLeftOut: OnLeftOut) {
  // Teachers copy their files to each new course, and the newest copy stays the longest.
  const newestFirst = courses.toSorted((a, b) => b.id - a.id);
  const files = await readMost(newestFirst, CONCURRENCY, onLeftOut, async (course) =>
    examFilesOf(await linksOfCourse(course, siteUrl), { ...course, page: String(course.id) }),
  );
  return papersWithAccess(files.flat(), async (url) => {
    const access = await accessTo(url);
    await sleep(PAUSE_MS);
    return access;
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
