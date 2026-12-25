/** Reads exams from public Canvas courses at Chalmers and GU (never signing in). */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { accessTo, fetchJson, openText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { textOf } from "../plain-text.ts";
import { attribute, canHaveExams, examFilesOf, LINK, linksOfText, papersWithAccess, type FileLink } from "./page-links.ts";
import type { ExamSource, OnLeftOut } from "./source.ts";

const CHALMERS_URL = "https://canvas.chalmers.se";
const GU_URL = "https://canvas.gu.se";
const GU_COURSES: Readonly<Record<string, string>> = { LGMA50: "MVE765", MMG710: "TMA362", MSG811: "MVE635" };
const CONCURRENCY = 3;
const PAUSE_MS = 400;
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

export const examPagesOfText = (html: string): string[] =>
  [...html.matchAll(LINK)].flatMap(([, tag = "", content = ""]) => {
    const slug = /\/courses\/\d+\/pages\/([^/?#]+)/.exec(attribute(tag, "href"))?.[1];
    return slug && canHaveExams(`${slug} ${textOf(content)}`) ? [slug] : [];
  });

export function itemsOfModules(html: string, courseUrl: string) {
  const modules = [...html.matchAll(/<div[^>]*\bclass="[^"]*\bcontext_module\b(?!_)[^"]*"[^>]*>/g)].map((m) => ({
    start: m.index,
    name: attribute(m[0], "aria-label"),
  }));
  const files: FileLink[] = [];
  const pages: string[] = [];
  for (const m of html.matchAll(/<li\s+id="context_module_item_\d+".*?<a([^>]*)>/gs)) {
    const [item, tag = ""] = m;
    const title = attribute(tag, "title");
    const context = modules.findLast(({ start }) => start < m.index)?.name ?? "";
    const file = /\bAttachment_(\d+)/.exec(item)?.[1];
    if (file) files.push({ url: `${courseUrl}/files/${file}`, names: [title], context, line: context });
    const page = /\bWikiPage_(\d+)/.exec(item)?.[1];
    if (page && canHaveExams(`${title} ${context}`)) pages.push(`page_id:${page}`);
  }
  return { files, pages };
}

async function openCourses(siteUrl: string): Promise<Course[]> {
  const courses: Course[] = [];
  for (let page = 1; ; page++) {
    const listed = await fetchJson(
      `${siteUrl}/api/v1/search/all_courses?public_only=true&per_page=${PER_PAGE}&page=${page}`,
      coursesSchema,
    );
    courses.push(...listed.map(({ course }) => course));
    if (!listed.length) return courses;
    await sleep(PAUSE_MS);
  }
}

async function linksOfCourse({ id, syllabus_body: syllabus }: Course, siteUrl: string): Promise<FileLink[]> {
  const links = linksOfText(syllabus ?? "", "", siteUrl);
  const pageIds = new Set(examPagesOfText(syllabus ?? ""));
  const modules = await openText(`${siteUrl}/courses/${id}/modules`, PAUSE_MS);
  if (modules) {
    const items = itemsOfModules(modules, `${siteUrl}/courses/${id}`);
    links.push(...items.files);
    for (const p of items.pages) pageIds.add(p);
  }
  const list = await openText(`${siteUrl}/api/v1/courses/${id}/pages?per_page=${PER_PAGE}`, PAUSE_MS);
  for (const page of list ? pageListSchema.parse(JSON.parse(list)) : [])
    if (page.front_page || canHaveExams(page.title)) pageIds.add(`page_id:${page.page_id}`);
  const read = new Set<number>();
  for (const pageId of pageIds) {
    const raw = await openText(`${siteUrl}/api/v1/courses/${id}/pages/${pageId}`, PAUSE_MS);
    if (!raw) continue;
    const { page_id, title, body } = pageSchema.parse(JSON.parse(raw));
    if (read.has(page_id)) continue;
    read.add(page_id);
    links.push(...linksOfText(body ?? "", title, siteUrl));
    for (const linked of examPagesOfText(body ?? "")) pageIds.add(linked);
  }
  return links;
}

async function papersOfCourses(courses: readonly Course[], siteUrl: string, onLeftOut: OnLeftOut) {
  const newestFirst = courses.toSorted((a, b) => b.id - a.id);
  const files = await readMost(newestFirst, CONCURRENCY, onLeftOut, async (course) =>
    examFilesOf(await linksOfCourse(course, siteUrl), course),
  );
  return papersWithAccess(files.flat(), (url) => accessTo(url, PAUSE_MS), CONCURRENCY);
}

export const sharedCoursesOf = (courses: readonly Course[]): Course[] =>
  courses.flatMap((course) => {
    const codes = Object.entries(GU_COURSES).flatMap(([gu, chalmers]) => (course.course_code?.includes(gu) ? [chalmers] : []));
    return codes.length > 0 ? [{ ...course, course_code: codes.join(" ") }] : [];
  });

export const canvas: ExamSource = {
  name: "canvas",
  fetchPapers: async (onLeftOut) => papersOfCourses(await openCourses(CHALMERS_URL), CHALMERS_URL, onLeftOut),
};

export const guCanvas: ExamSource = {
  name: "gu-canvas",
  fetchPapers: async (onLeftOut) => papersOfCourses(sharedCoursesOf(await openCourses(GU_URL)), GU_URL, onLeftOut),
};
