/** Reads the exams that the teacher of Fluid Mechanics and Compressible Flow has on courses.g3dflow.com, named by date. */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "./fetch-text.ts";
import { pairFiles, readFileName } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const COURSES = [
  { code: "MTF053", page: "https://courses.g3dflow.com/fluidmech/exams/" },
  { code: "TME085", page: "https://courses.g3dflow.com/compflow/exams/" },
];
const COMMENT = /<!--.*?-->/gs;
const LINK = /href="([^"]*?)([^"/]+\.pdf)"/g;

/** The exams that `html` links to. The teacher comments out the ones that should not show. */
export const papersOfPage = (html: string, { code, page }: (typeof COURSES)[number]): Omit<SourcedPaper, "source">[] =>
  pairFiles(
    [...html.replaceAll(COMMENT, "").matchAll(LINK)].flatMap(([, folder = "", name = ""]) => {
      const file = readFileName(name);
      return file ? [{ ...file, code, url: new URL(folder + name, page).href }] : [];
    }),
  );

export const g3dflow: ExamSource = {
  name: "g3dflow",
  fetchPapers: async () => (await Promise.all(COURSES.map(async (course) => papersOfPage(await fetchText(course.page), course)))).flat(),
};
