/**
 * Reads the exam archive at indomet.github.io, where anyone can upload an old exam. Its sitemap lists the course pages,
 * each named by every code of its course at Chalmers and GU, and each page links to files such as
 * "2024-01-09-exam-with-solutions.pdf".
 */
import { fetchText } from "./fetch-text.ts";
import { courseCodesIn, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import { readMost } from "./read-most.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://indomet.github.io/exam-archive";
const CONCURRENCY = 3;

const COURSE_PAGE = /<loc>([^<]*\/courses\/chalmers-[^<]+)<\/loc>/g;
const PDF = /href="([^"]+\/exams\/pdf\/[^"]+\.pdf)"/g;

export const coursePagesOf = (sitemap: string) => [...new Set([...sitemap.matchAll(COURSE_PAGE)].map(([, url]) => url!))];

/** The exam files that the course page at `pageUrl` links to, for every code in its address. */
export const examFilesOf = (html: string, pageUrl: string): LinkedFile[] =>
  [...html.matchAll(PDF)].flatMap(([, href = ""]) => {
    const { href: url } = new URL(href, BASE_URL);
    const file = readFileName(url.split("/").at(-1) ?? "");
    return file ? courseCodesIn(pageUrl).map((code) => ({ ...file, code, url })) : [];
  });

export const indomet: ExamSource = {
  name: "indomet",
  async fetchPapers(onLeftOut) {
    const pages = coursePagesOf(await fetchText(`${BASE_URL}/sitemap.xml`));
    return pairFiles((await readMost(pages, CONCURRENCY, onLeftOut, async (page) => examFilesOf(await fetchText(page), page))).flat());
  },
};
