/** Reads the exams that teachers link to on their own course pages, in files named by date. */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";
import { fetchText } from "../http.ts";
import { pairFiles, readFileName, readMockName, type LinkedPaper } from "./file-name.ts";
import { withoutComments } from "./page-links.ts";
import type { ExamSource } from "./source.ts";

/**
 * The exams of machine-oriented programming, with their solutions in the same files. It is only a folder, but its teacher
 * calls it a web page and links to its files from Canvas. The files name the course, or its credits.
 */
const MACHINE_ORIENTED_PROGRAMMING = "https://www.cse.chalmers.se/edu/resources/mop/exams/";

interface CoursePage {
  codes: readonly string[];
  page: string;
  /** Which of the page's files are of these courses, when it has others too. Each has both an exam and its solutions. */
  together?: RegExp;
}

const COURSES: readonly CoursePage[] = [
  { codes: ["MTF053"], page: "https://courses.g3dflow.com/fluidmech/exams/" },
  { codes: ["TME085"], page: "https://courses.g3dflow.com/compflow/exams/" },
  { codes: ["TIN172", "TIN175"], page: "https://chalmersgu-ai-course.github.io/written-examination.html" },
  { codes: ["EDA488"], page: MACHINE_ORIENTED_PROGRAMMING, together: /EDA488|-6hp|Hemtentamen-2021-08-20-L/ },
  { codes: ["EDA482", "EDA483", "DAT017"], page: MACHINE_ORIENTED_PROGRAMMING, together: /7,5hp/ },
  { codes: ["EDA483"], page: MACHINE_ORIENTED_PROGRAMMING, together: /EDA483/ },
  { codes: ["EDA482", "EDA487"], page: MACHINE_ORIENTED_PROGRAMMING, together: /EDA482,7|MOP-Hemtentamen-.*-L/ },
  // The first pages of the home exams list their courses.
  { codes: ["DAT017"], page: MACHINE_ORIENTED_PROGRAMMING, together: /MOP-(DAT017|Hemtentamen-(?!2021-06-04).*-L)/ },
  { codes: ["DAT390"], page: MACHINE_ORIENTED_PROGRAMMING, together: /MOP-(DAT390|Hemtentamen-(?!2020-03-16|2021-06-04).*-L)/ },
];
const LINK = /href="([^"]*?)([^"/]+\.pdf)"/g;

/** The exams that `html` links to. A teacher comments out the ones that should not show. */
export const papersOfPage = (html: string, { codes, page, together }: CoursePage): Omit<SourcedPaper, "source">[] =>
  pairFiles(
    [...withoutComments(html).matchAll(LINK)].flatMap(([, folder = "", name = ""]): LinkedPaper[] => {
      const fileName = decodeURIComponent(name);
      const file = !together || together.test(fileName) ? (readFileName([fileName]) ?? readMockName([fileName])) : null;
      const both = together && { hasPaper: true, hasSolution: true };
      return file ? codes.map((code) => ({ ...file, ...both, code, url: new URL(folder + name, page).href, page })) : [];
    }),
  );

export const coursePages: ExamSource = {
  name: "course-pages",
  fetchPapers: async () => (await Promise.all(COURSES.map(async (course) => papersOfPage(await fetchText(course.page), course)))).flat(),
};
