/**
 * Titles and descriptions for each page. The router sets the titles in the browser, in the language picked, and the
 * build writes them, with the descriptions, into the HTML that link previews read. Link previews run no JavaScript and
 * know no language, so the build writes English. The build imports this file, so imports use relative paths.
 */
import type { CourseSummary } from "../domain/snapshot.ts";
import { WRAPPED_YEAR } from "../domain/wrapped.ts";
import { en } from "./i18n/en.ts";

export const SITE_NAME = "U345";
export const HOME_HEADING = en.layout.siteHeading;
export const HOME_DESCRIPTION = "Pass rate, grades, every exam date on record and course survey ratings for every Chalmers course.";

export const WRAPPED_HEADING = en.wrapped.title(WRAPPED_YEAR);
export const WRAPPED_DESCRIPTION =
  "Five questions about the year's exam results, answered by hand and marked in red. The grade is U, 3, 4 or 5.";

/** The size of the link preview images that `api/og.tsx` draws. */
export const DRAWN_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export const pageTitle = (heading: string) => `${heading} · ${SITE_NAME}`;

export const courseHeading = ({ code, name }: Pick<CourseSummary, "code" | "name">) => `${code} ${name}`;

/** The link preview image shows the course's numbers, so the text stays one short line. */
export const courseDescription = ({ paperCount }: Pick<CourseSummary, "paperCount">) => {
  const contents = ["Exam results", ...(paperCount > 0 ? [en.papers.count(paperCount)] : []), "course survey ratings"];
  return `${en.format.list(contents)} for this Chalmers course.`;
};
