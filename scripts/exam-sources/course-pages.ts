/** Reads the exams that teachers link to on their own course pages, in files named by date. */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "./fetch-text.ts";
import { pairFiles, readFileName } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const COURSES = [
  { codes: ["MTF053"], page: "https://courses.g3dflow.com/fluidmech/exams/" },
  { codes: ["TME085"], page: "https://courses.g3dflow.com/compflow/exams/" },
  { codes: ["TIN172", "TIN175"], page: "https://chalmersgu-ai-course.github.io/written-examination.html" },
];
const COMMENT = /<!--.*?-->/gs;
const LINK = /href="([^"]*?)([^"/]+\.pdf)"/g;

/** The exams that `html` links to. A teacher comments out the ones that should not show. */
export const papersOfPage = (html: string, { codes, page }: (typeof COURSES)[number]): Omit<SourcedPaper, "source">[] =>
  pairFiles(
    [...html.replaceAll(COMMENT, "").matchAll(LINK)].flatMap(([, folder = "", name = ""]) => {
      const file = readFileName([name]);
      return file ? codes.map((code) => ({ ...file, code, url: new URL(folder + name, page).href })) : [];
    }),
  );

export const coursePages: ExamSource = {
  name: "course-pages",
  fetchPapers: async () => (await Promise.all(COURSES.map(async (course) => papersOfPage(await fetchText(course.page), course)))).flat(),
};
