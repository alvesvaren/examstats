/**
 * Reads the exam archive at indomet.github.io, where anyone can upload an old exam. Its sitemap lists the course pages,
 * each named by every code of its course at Chalmers and GU, and each page links to files such as
 * "2024-01-09-exam-with-solutions.pdf".
 */
import { fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { underTheirCourse } from "./covers.ts";
import { courseCodesIn, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://indomet.github.io/exam-archive";
const CONCURRENCY = 3;

const COURSE_PAGE = /<loc>([^<]*\/courses\/chalmers-[^<]+)<\/loc>/g;
const PDF = /href="([^"]+\/exams\/pdf\/[^"]+\.pdf)"/g;

export const coursePagesOf = (sitemap: string) => [...new Set([...sitemap.matchAll(COURSE_PAGE)].map(([, url]) => url!))];

/**
 * The exam files that the course page at `pageUrl` links to, for every code in its address. The solutions of a quiz are
 * named like those of an exam, so they follow the paper of their day.
 */
export function examFilesOf(html: string, pageUrl: string): LinkedFile[] {
  const files = [...html.matchAll(PDF)].flatMap(([, href = ""]) => {
    const { href: url } = new URL(href, BASE_URL);
    const file = readFileName([url.split("/").at(-1) ?? ""]);
    return file ? [{ ...file, url }] : [];
  });
  return files.flatMap((file) => {
    const papers = files.filter(({ date, hasPaper }) => hasPaper && date === file.date);
    const isOfQuiz = papers.length > 0 && papers.every(({ kind }) => kind === "quiz");
    return courseCodesIn(pageUrl).map((code) => ({ ...file, ...(isOfQuiz && { kind: "quiz" as const }), code }));
  });
}

export const indomet: ExamSource = {
  name: "indomet",
  async fetchPapers(onLeftOut) {
    const pages = coursePagesOf(await fetchText(`${BASE_URL}/sitemap.xml`));
    const files = await readMost(pages, CONCURRENCY, onLeftOut, async (page) => examFilesOf(await fetchText(page), page));
    return underTheirCourse(pairFiles(files.flat()));
  },
};
