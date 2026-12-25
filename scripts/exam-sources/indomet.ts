/** Reads indomet.github.io/exam-archive from its sitemap and per-course pages. */
import { fetchText } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { underTheirCourse } from "./covers.ts";
import { courseCodesIn, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const BASE_URL = "https://indomet.github.io/exam-archive";

export const coursePagesOf = (sitemap: string) => [
  ...new Set([...sitemap.matchAll(/<loc>([^<]*\/courses\/chalmers-[^<]+)<\/loc>/g)].map(([, url]) => url!)),
];

export function examFilesOf(html: string, pageUrl: string): LinkedFile[] {
  const files = [...html.matchAll(/href="([^"]+\/exams\/pdf\/[^"]+\.pdf)"/g)].flatMap(([, href = ""]) => {
    const url = new URL(href, BASE_URL).href;
    const file = readFileName([url.split("/").at(-1) ?? ""]);
    return file ? [{ ...file, url }] : [];
  });
  return files.flatMap((file) => {
    const papers = files.filter(({ date, hasPaper }) => hasPaper && date === file.date);
    const isQuiz = papers.length > 0 && papers.every(({ kind }) => kind === "quiz");
    return courseCodesIn(pageUrl).map((code) => ({ ...file, ...(isQuiz && { kind: "quiz" as const }), code }));
  });
}

export const indomet: ExamSource = {
  name: "indomet",
  async fetchPapers(onLeftOut) {
    const pages = coursePagesOf(await fetchText(`${BASE_URL}/sitemap.xml`));
    const files = await readMost(pages, 3, onLeftOut, async (page) => examFilesOf(await fetchText(page), page));
    return underTheirCourse(pairFiles(files.flat()));
  },
};
