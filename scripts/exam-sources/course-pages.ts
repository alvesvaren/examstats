/** Reads standalone teacher course pages and the MOP exams folder shared as a page. */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "../http.ts";
import { pairFiles, readFileName } from "./file-name.ts";
import { withoutComments } from "./page-links.ts";
import type { ExamSource } from "./source.ts";

const MOP = "https://www.cse.chalmers.se/edu/resources/mop/exams/";
const COURSES: readonly { codes: readonly string[]; page: string; together?: RegExp }[] = [
  { codes: ["MTF053"], page: "https://courses.g3dflow.com/fluidmech/exams/" },
  { codes: ["TME085"], page: "https://courses.g3dflow.com/compflow/exams/" },
  { codes: ["TIN172", "TIN175"], page: "https://chalmersgu-ai-course.github.io/written-examination.html" },
  { codes: ["EDA488"], page: MOP, together: /EDA488|-6hp|Hemtentamen-2021-08-20-L/ },
  { codes: ["EDA482", "EDA483", "DAT017"], page: MOP, together: /7,5hp/ },
  { codes: ["EDA483"], page: MOP, together: /EDA483/ },
  { codes: ["EDA482", "EDA487"], page: MOP, together: /EDA482,7|MOP-Hemtentamen-.*-L/ },
  { codes: ["DAT017"], page: MOP, together: /MOP-(DAT017|Hemtentamen-(?!2021-06-04).*-L)/ },
  { codes: ["DAT390"], page: MOP, together: /MOP-(DAT390|Hemtentamen-(?!2020-03-16|2021-06-04).*-L)/ },
];

export const papersOfPage = (html: string, { codes, page, together }: (typeof COURSES)[number]): Omit<SourcedPaper, "source">[] =>
  pairFiles(
    [...withoutComments(html).matchAll(/href="([^"]*?)([^"/]+\.pdf)"/g)].flatMap(([, folder = "", name = ""]) => {
      const fileName = decodeURIComponent(name);
      const file = !together || together.test(fileName) ? readFileName([fileName]) : null;
      return file
        ? codes.map((code) => ({
            ...file,
            ...(together && { hasPaper: true, hasSolution: true }),
            code,
            url: new URL(folder + name, page).href,
          }))
        : [];
    }),
  );

export const coursePages: ExamSource = {
  name: "course-pages",
  fetchPapers: async () => (await Promise.all(COURSES.map(async (c) => papersOfPage(await fetchText(c.page), c)))).flat(),
};
