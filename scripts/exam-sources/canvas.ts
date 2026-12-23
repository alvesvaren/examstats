/**
 * Reads the exams that teachers have in the courses on Canvas that they have opened to everyone. Each year's course
 * is a course of its own there. Its files are linked from its modules, its pages and its syllabus. No request is
 * signed in, so a course that is not open answers with an error and is left out.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { PAPER_LINKS } from "../../src/domain/exam-papers.ts";
import { mapConcurrent } from "../map-concurrent.ts";
import { paragraphsOf } from "../plain-text.ts";
import { accessTo, fetchText, FINAL_STATUSES, StatusError, type Access } from "./fetch-text.ts";
import {
  courseCodesIn,
  digitOrderOf,
  mentionsExams,
  isDocument,
  isPractice,
  pairFiles,
  readFileName,
  YEAR_LENGTH,
  type ExamFile,
  type LinkedFile,
} from "./file-name.ts";
import { readMost } from "./read-most.ts";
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

export interface FileLink {
  url: string;
  /** What the link says, and the name of the file when the link has it. */
  names: readonly string[];
  /** The words around the link, which say whether a file named only by a date is an exam. */
  context: string;
  /** What stands before the link on its own line or table row, or the name of its module, which can hold the date of an exam. */
  line: string;
  /** What stands between the link and the next one on its line, as in "Here is the exam from 29 October 2026". */
  after?: string;
  /** The year in the nearest heading, or in a paragraph of nothing but a year, that the link stands under. */
  year?: string;
  /** Whether that year is the first of a study year, as in "2023/2024". */
  isStudyYear?: boolean;
  /** The heading of the link's column in a table, which can name one of several courses. */
  column?: string;
}

export const textOf = (html: string) => paragraphsOf(html).join(" ");
export const attribute = (tag: string, name: string) =>
  textOf(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag)?.slice(1).find(Boolean) ?? "");

/** How much text before a link belongs to it. */
const CONTEXT_LENGTH = 200;
/** Ends at the next link or cell too, since some old pages close a link wrongly or not at all. */
export const LINK = /<a(\s[^>]*)>(.*?)(?=<\/a|<a\s|<\/?t[dr]\b|<\/li|$)/gis;
const COMMENT = /<!--.*?-->/gs;
/** What visitors see of a page. Teachers comment out what should not show. */
export const withoutComments = (html: string) => html.replaceAll(COMMENT, "");
const LINE_START = /<(?:p|li|div|br|h\d|tr)\b/gi;
const LINE_END = /<a\s|<\/?(?:p|li|div|h\d|tr|td)\b|<br/i;
const CELL_START = /<t[dh]\b/i;
/** More columns or rows than any table of exams has. */
const MAX_SPAN = 100;
const SOLUTIONS_LINK = /^(<\/a>)?(\s|&nbsp;|,|och|and|<\/?span[^>]*>)*<a\s[^>]*>[^<]*(lös|sol|svar|facit)[^<]*<\/a>/i;
const HEADING = /<(h\d|strong|summary)\b[^>]*>(.*?)<\/\1>/gis;
/** What can say which year the files below it are of. */
const YEAR_HEADING = /<(h\d|strong|summary|p|b)\b[^>]*>((?:(?!<\/?\1\b|<a\s).)*)<\/\1>/gis;
/** "2023", "Tentor 2023/2024:" and "2024-2025", which starts with the year of its exams. */
const ONLY_YEAR = /^\D*(20\d\d)(\s*[-–/]\s*(?:20\d\d|\d\d?))?\D*$/;
const CANVAS_FILE = /\/courses\/\d+\/files\/\d+/;
/** Files that teachers share from their own Dropbox. */
const DROPBOX_PDF = /^https:\/\/www\.dropbox\.com\/(s|scl\/fi)\/\w+\/[^/?]+\.pdf(\?|$)/i;
const CHALMERS_PDF = /^https?:\/\/([\w-]+\.)*chalmers\.se\/.*\.pdf$/i;

/** The address of the file that `href` opens, without the parts that only say how it was reached. */
function fileUrlOf(href: string, siteUrl: string): string | null {
  const url = URL.parse(href, siteUrl);
  if (!url) return null;
  if (url.origin === siteUrl) {
    const path = CANVAS_FILE.exec(url.pathname)?.[0];
    return path ? `${siteUrl}${path}` : null;
  }
  return CHALMERS_PDF.test(url.href) || DROPBOX_PDF.test(url.href) ? url.href : null;
}

/** The name of the file at `url`, with its spaces and letters instead of their codes when they read as such. */
function fileNameOf(url: string): string {
  const name = new URL(url).pathname.split("/").at(-1) ?? "";
  try {
    // Some files have a "%20" in the name itself, which its address then encodes again.
    return decodeURIComponent(name).replaceAll("%20", " ");
  } catch {
    // Old servers have names in the encoding from before UTF-8, with "%F6" for "ö".
    return name.replaceAll(/%([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16)));
  }
}

/** The text of the line or table row that ends where `html` ends. */
function lastLineOf(html: string): string {
  const lower = html.toLowerCase();
  const row = lower.lastIndexOf("<tr");
  const start = row > lower.lastIndexOf("</tr") ? row : ([...html.matchAll(LINE_START)].at(-1)?.index ?? 0);
  return textOf(html.slice(start));
}

/** The text after a link on its line, or after that to its solutions, as in "[Tenta] och [lösningar], 15.01.22". */
function textAfter(rest: string): string {
  const [text = ""] = rest.split(LINE_END, 1);
  const solutions = SOLUTIONS_LINK.exec(rest)?.[0];
  return textOf(solutions ? (rest.slice(solutions.length).split(LINE_END, 1)[0] ?? "") : text);
}

/** How many columns or rows a table cell takes up. */
const spanOf = (cell: string, name: "colspan" | "rowspan") => {
  const span = Number(attribute(/^<td[^>]*>/i.exec(cell)?.[0] ?? "", name)) || 1;
  return Math.min(Math.max(span, 1), MAX_SPAN);
};

/** The first cell of the table column that a link right after `before` is in. */
function columnOf(before: string): string {
  const table = before.slice(before.toLowerCase().lastIndexOf("<table"));
  if (!/^<table/i.test(table) || /<\/table/i.test(table)) return "";
  /** The cell of each column in the row so far, and how many more rows it goes on for. */
  let columns: ({ cell: string; rowsLeft: number } | undefined)[] = [];
  let headings: string[] = [];
  let column = -1;
  const rows = table.split(/<tr\b/i).slice(1);
  for (const [index, row] of rows.entries()) {
    const above = columns;
    columns = [];
    for (const [i, held] of above.entries()) if (held && held.rowsLeft > 0) columns[i] = { ...held, rowsLeft: held.rowsLeft - 1 };
    column = -1;
    for (const part of row.split(CELL_START).slice(1)) {
      const cell = `<td${part}`;
      do column++;
      while (columns[column]);
      for (let i = 0; i < spanOf(cell, "colspan"); i++) columns[column + i] = { cell, rowsLeft: spanOf(cell, "rowspan") - 1 };
    }
    if (index === 0) headings = Array.from(columns, (heading) => heading?.cell ?? "");
  }
  return rows.length > 1 && column >= 0 ? textOf(headings[column] ?? "") : "";
}

/** The headings in `html` and where each ends, with the year of those that name one. */
const yearHeadingsOf = (html: string) =>
  [...html.matchAll(YEAR_HEADING)].flatMap((match) => {
    const [all, tag = "", content = ""] = match;
    // "Tentor 2019/2020 (p.g.a. pandemin utgick en)" has a remark.
    const text = textOf(content)
      .replaceAll(/\(.*?\)/g, "")
      .trim();
    const [, year, end] = ONLY_YEAR.exec(text) ?? [];
    // Other paragraphs say nothing of what follows them, but another heading or several years start a section without a year.
    const isHeading = /20\d\d/.test(text) || (tag.toLowerCase() !== "p" && /[a-zåäö]/i.test(text));
    return year || isHeading ? [{ end: match.index + all.length, year, isStudyYear: Boolean(end) }] : [];
  });

/** The files that a page with `title` at `siteUrl` links to, or a syllabus. */
export function linksOfText(page: string, title: string, siteUrl: string): FileLink[] {
  const html = withoutComments(page);
  const headings = [...html.matchAll(HEADING)].map((match) => ({ end: match.index + match[0].length, text: textOf(match[2] ?? "") }));
  const sections = yearHeadingsOf(html);
  const links = [...html.matchAll(LINK)].flatMap((match) => {
    const [, tag = "", content = ""] = match;
    const url = fileUrlOf(attribute(tag, "href"), siteUrl);
    if (!url) return [];
    const heading = headings.findLast(({ end }) => end <= match.index)?.text ?? "";
    const before = html.slice(0, match.index);
    const section = sections.findLast(({ end }) => end <= match.index);
    const names = CANVAS_FILE.test(url) ? [attribute(tag, "title"), textOf(content)] : [fileNameOf(url), textOf(content)];
    const isEmpty = !textOf(content) && !content.includes("<img");
    if (isEmpty && (readFileName(names)?.date.length ?? 0) <= YEAR_LENGTH) return [];
    return [
      {
        isEmpty,
        url,
        names,
        context: `${title} ${heading} ${textOf(before).slice(-CONTEXT_LENGTH)}`,
        line: lastLineOf(before),
        after: textAfter(html.slice(match.index + match[0].length)),
        year: section?.year,
        isStudyYear: section?.isStudyYear,
        column: columnOf(before),
      },
    ];
  });
  // Editors leave empty links behind on lines about other exams. Nobody sees them, so only the file's own name counts.
  const [visible = [], empty = []] = [false, true].map((isEmpty) => links.filter((link) => link.isEmpty === isEmpty));
  return [...visible, ...empty.map((link) => ({ ...link, line: "", after: "" }))].map(({ isEmpty: _, ...link }) => link);
}

/** Whether a page called `title` can have old exams. Teachers often list them in the course memo, the "kurs-PM". */
export const canHaveExams = (title: string) => mentionsExams(title) || /(kurs|course)[- ]?pm/i.test(title);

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

/**
 * What Canvas and teachers call a link whose line says what it is, as in "Tenta 2 juni 2023 med lösningar: pdf-fil", and
 * the name that a scanner gives a file, with the date of the scan.
 */
const SAYS_NOTHING =
  /^(länk|link|pdf|pdf-file?|file?|bilaga|här|here|förhandsgranska dokumentet|preview the document|(skanna|scan)[ _-].*)?[.:]?$/i;

/** Ends the words before a link when its file has the solutions too, as in "Tenta 14/03/09 med lösningar PDF". */
const WITH_SOLUTIONS = /(?<![a-zåäö])(med|with) (lösning|solution)[a-zåäö]*:?$/i;

/** Says when the exam that a link names was, as in "Here is the exam from 29 October 2026". */
const FROM_DAY = /^\s*(från|from|given|den|for|för)(?![a-zåäö])|^\s*[,:]\s*\d\d[.-]?\d\d[.-]?\d\d(?!\d)/i;

/** A day before a link, which is that of its exam. */
const DAY = /(?<!\d)(?:20)?\d\d[.-]?\d\d[.-]?\d\d(?!\d)/;

/**
 * Which of its year's exams one is, as in "Ordinarie tenta", "Andra omtentan" and "Tenta 3", each in a group of its own.
 * A plain "re-exam" stands beside a "second re-exam", but a plain "omtenta" can be either and matches without a group.
 */
const SITTING = new RegExp(
  [
    /(ordinarie|(?<![a-z])examens?(?![a-z]))/,
    /((?:första|first) (?:om|re-?ex)|omtenta(?:men)?[-_ ]*1(?!\d)|re-?exam(?!(?:ination)?[-_ ]*2(?!\d)))/,
    /((?:andra|second) (?:om|re-?ex)|(?:omtenta(?:men)?|re-?exam(?:ination)?)[-_ ]*2(?!\d))/,
    /(?<!om|del|re-?)(?:tenta(?:men)?|exam)[-_ ]*([1-3])(?!\d)/,
    /omtenta/,
  ]
    .map(({ source }) => source)
    .join("|"),
  "gi",
);

/** A part of an exam, as in "Tenta 1 2023 del A". */
const PART = /(?<![a-zåäö])(?:del|part)[-_ ]*([1-9a-d])(?![a-zåäö\d])/i;

/** Whether `text` has the study year that starts in `year`, as in "2022:23" and "2022-2023". */
const isStudyYearIn = (text: string, year: string) =>
  new RegExp(`${year}\\s*[-–_:/ ]?\\s*(?:20)?${String(Number(year) + 1).slice(2)}(?!\\d)`).test(text);

/** The number that a match of `SITTING` says, or 0 for a plain "omtenta". */
const numberOf = ([, ...groups]: RegExpExecArray) => Number(groups.at(-1) ?? groups.findIndex(Boolean) + 1);

/** The number in the year of the exam that a link is to, when its line or name says it. */
function sittingOf(line: string, names: readonly string[]): number | undefined {
  // The link's own words end its line, as in "Andra [omtentan]", and a line can go on from one exam to the next.
  const own = names.join(" ");
  const last = [...`${own} ${line} ${names.at(-1)}`.matchAll(SITTING)].map(numberOf).at(-1);
  // "Omtenta" on a link to "Omtenta1_2019.pdf" says less than the name.
  const number = last === 0 ? Math.max(...[...own.matchAll(SITTING)].map(numberOf), 0) : last;
  return number || undefined;
}

/**
 * An exam that only has its year, as "Omtenta 1" under "2023", with which of the year's exams it is. A year from the
 * heading counts only with that, since the exams of the year would be the same exam without it.
 */
function examOfYear(link: FileLink, names: readonly string[], named: ExamFile | null): ExamFile | null {
  const { line, after = "" } = link;
  if (isPractice(line)) return named;
  const [, yearAfter, endAfter] = (FROM_DAY.test(after) && ONLY_YEAR.exec(after.trim())) || [];
  const year = yearAfter ?? link.year;
  const file = named ?? (year ? readFileName(names, year) : null);
  const number = sittingOf(line, names);
  if (!file || file.date.length !== YEAR_LENGTH || file.kind === "quiz" || !number) return named;
  const isHeadingStudyYear = yearAfter ? Boolean(endAfter) : Boolean(link.isStudyYear);
  // "TMA976_2023_Exam2.pdf" stands under "2022/2023".
  const isInHeading = isHeadingStudyYear && year && [0, 1].includes(Number(file.date) - Number(year));
  const isStudyYear =
    isInHeading || isStudyYearIn(`${names.join(" ")} ${line}`, file.date) || /(?<![a-zåäö])ht[- _]?\d\d(?!\d)/i.test(names.join(" "));
  const part = PART.exec(names.join(" "))?.[1]?.toUpperCase();
  const variant = part ? `${number} ${part}` : String(number);
  return { ...file, ...(isInHeading && { date: year }), variant, label: variant, sitting: { number, isStudyYear } };
}

const yearsAfter = (date: string, years: number) => String(Number(date.slice(0, YEAR_LENGTH)) + years);

/** Teachers go on adding later exams to the pages of a course, but not for longer than this. */
const MAX_YEARS_OF_USE = 5;

/**
 * The month after the last exam of a course created on `date`. Teachers create a spring course in the autumn before, and
 * its last re-exam can be in January, two years after it was created.
 */
const monthAfterExamsOf = (date: string) => `${yearsAfter(date, 2)}-02`;

interface NamedLink {
  file: ExamFile;
  /** The courses among those that share the page that the file or its line names. */
  named: readonly string[];
}

/**
 * Whether the course `code` has a file of its own in place of `one`. Courses that share a page mostly share their exams too,
 * whichever of them a file names, but some have one each, as in "tes TMV137, tes MVE630".
 */
const hasOwnFile = (code: string, one: NamedLink, all: readonly NamedLink[]) =>
  one.named.length > 0 &&
  !one.named.includes(code) &&
  all.some(
    ({ named, file }) =>
      named.includes(code) &&
      !named.some((other) => one.named.includes(other)) &&
      (["date", "kind", "hasPaper", "hasSolution"] as const).every((key) => file[key] === one.file[key]),
  );

/**
 * The exam files among `links`, for every course code that the course goes by or that a file's name mentions. When most
 * files of a folder are named with the day first, a name that can mean two days most likely has the day first too.
 */
export function examFilesOf(links: readonly FileLink[], course: Pick<Course, "course_code" | "name" | "created_at">): LinkedFile[] {
  const ownCodes = courseCodesIn([course.course_code, course.name].join(" "));
  const linked = links.flatMap((link) => {
    const { url, names: given, context, line, after = "" } = link;
    const telling = given.filter((name) => !SAYS_NOTHING.test(name));
    // Canvas cuts long link texts short, so one that only starts the file's name says nothing more.
    const names = [...new Set(telling.length > 0 ? telling : [line])].filter(
      (name, _, all) => !all.some((other) => other !== name && other.startsWith(name)),
    );
    if (!isDocument(names[0] ?? "")) return [];
    // "Lösning" on a link and "MVE013_231023.pdf" on its file say more together than apart.
    const read = readFileName(names, line);
    const hasDay = read && read.date.length > YEAR_LENGTH;
    const file = hasDay
      ? read
      : examOfYear(link, names, (FROM_DAY.test(after) && !DAY.test(line) ? readFileName(names, after) : null) ?? read);
    // A link such as "Series solutions" on a line with a year is seldom of an exam.
    const isVague = file?.date.length === YEAR_LENGTH && !mentionsExams([...names, line].join(" "));
    if (!file || isVague || !mentionsExams([...names, context].join(" "))) return [];
    const codes = [...new Set([...ownCodes, ...courseCodesIn(names.join(", "))])];
    const [named = []] = [names.join(", "), link.column ?? "", line]
      .map((text) => courseCodesIn(text).filter((code) => ownCodes.includes(code)))
      .filter((found) => found.length > 0);
    const said = given.at(-1);
    // A link without words of its own can come after the line of another file.
    const isWithSolutions = said && SAYS_NOTHING.test(said) && WITH_SOLUTIONS.test(line.trim());
    return { name: names.join(" "), file: isWithSolutions ? { ...file, hasSolution: true } : file, codes, named, url };
  });
  const files = linked.map((one) => ({ ...one, codes: one.codes.filter((code) => !hasOwnFile(code, one, linked)) }));
  const latest = course.created_at ? monthAfterExamsOf(course.created_at) : "";
  const abandoned = course.created_at && yearsAfter(course.created_at, MAX_YEARS_OF_USE);
  // A page can link to a file twice, and only one of the links need say when its exam was.
  const dated = new Set(files.flatMap(({ file, url }) => (!file.otherDate && file.date.length > YEAR_LENGTH ? [url] : [])));
  const settledFiles = files.filter(({ file, url }) => !file.otherDate || !dated.has(url));
  // A course can link to files of other courses and sites, which can have another order.
  return [...Map.groupBy(settledFiles, ({ url }) => url.slice(0, url.lastIndexOf("/"))).values()].flatMap((folder) => {
    const isDayFirst = digitOrderOf(folder, latest) === "day";
    return folder.flatMap(({ file, codes, url }) => {
      const { date, otherDate } = file;
      const possible = [date, otherDate].filter((day) => day && !(abandoned && day > abandoned));
      if (otherDate && possible.length === 1)
        return codes.map((code) => ({ ...file, date: possible[0]!, otherDate: undefined, code, url }));
      const settled = isDayFirst && otherDate ? { ...file, date: otherDate, otherDate: date } : file;
      return codes.map((code) => ({ ...settled, code, url }));
    });
  });
}

/** The text at `url`, or null when Canvas keeps it from visitors or no longer has it. */
async function openText(url: string): Promise<string | null> {
  try {
    return await fetchText(url);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause instanceof StatusError && FINAL_STATUSES.includes(cause.status)) return null;
    throw error;
  } finally {
    await sleep(PAUSE_MS);
  }
}

async function openCourses(siteUrl: string): Promise<Course[]> {
  const courses: Course[] = [];
  for (let page = 1; ; page++) {
    const listed = coursesSchema.parse(
      JSON.parse(await fetchText(`${siteUrl}/api/v1/search/all_courses?public_only=true&per_page=${PER_PAGE}&page=${page}`)),
    );
    courses.push(...listed.map(({ course }) => course));
    if (listed.length === 0) return courses;
    await sleep(PAUSE_MS);
  }
}

async function linksOfCourse({ id, syllabus_body: syllabus }: Course, siteUrl: string): Promise<FileLink[]> {
  const links = linksOfText(syllabus ?? "", "", siteUrl);
  const pageIds = new Set(examPagesOfText(syllabus ?? ""));
  const modules = await openText(`${siteUrl}/courses/${id}/modules`);
  if (modules) {
    const { files, pages } = itemsOfModules(modules, `${siteUrl}/courses/${id}`);
    links.push(...files);
    for (const page of pages) pageIds.add(page);
  }
  const list = await openText(`${siteUrl}/api/v1/courses/${id}/pages?per_page=${PER_PAGE}`);
  for (const page of list ? pageListSchema.parse(JSON.parse(list)) : [])
    if (page.front_page || canHaveExams(page.title)) pageIds.add(`page_id:${page.page_id}`);
  const read = new Set<number>();
  // A set goes on to what is added while it is read, so a page about exams can lead to another.
  for (const pageId of pageIds) {
    const page = await openText(`${siteUrl}/api/v1/courses/${id}/pages/${pageId}`);
    if (!page) continue;
    const { page_id, title, body } = pageSchema.parse(JSON.parse(page));
    if (read.has(page_id)) continue;
    read.add(page_id);
    links.push(...linksOfText(body ?? "", title, siteUrl));
    for (const linked of examPagesOfText(body ?? "")) pageIds.add(linked);
  }
  return links;
}

/**
 * `files` without those that only have the year of what another page or link to the same file has the month or day of. An
 * exam and solutions in files of their own stay, since the other link can be to only one of them.
 */
function withoutVaguerDates(files: readonly LinkedFile[]): LinkedFile[] {
  const sameFile = Map.groupBy(files, ({ code, url }) => `${code} ${url}`);
  return files.filter(
    ({ code, url, date, sitting, hasPaper, hasSolution }) =>
      !((sitting ?? (hasPaper && hasSolution)) && date.length === YEAR_LENGTH) ||
      // The re-exam of a year can be in the next one.
      !sameFile.get(`${code} ${url}`)?.some((other) => other.date.length > YEAR_LENGTH && (sitting ?? other.date.startsWith(date))),
  );
}

/** Files of the same exam have the same key. Without a day, only their labels tell exams apart. */
const examKeyOf = ({ code, date, kind, variant, label }: LinkedFile) =>
  `${code} ${date} ${kind} ${date.length === YEAR_LENGTH ? label : (variant ?? "")}`;

/**
 * The papers in `linked` that `check` can reach. A teacher can lock a module that is still listed, and an older course can
 * have the same exam open, so a file that needs a login makes way for the next one, and stays only when no other has as much.
 */
export async function papersWithAccess(linked: readonly LinkedFile[], check: (url: string) => Promise<Access>) {
  const files = withoutVaguerDates(linked);
  const access = new Map<string, Access>();
  const accessOf = (url: string | null) => (url === null ? undefined : access.get(url));
  for (;;) {
    const existing = files.filter(({ url }) => accessOf(url) !== "gone");
    const openByExam = Map.groupBy(
      existing.filter(({ url }) => accessOf(url) !== "login"),
      examKeyOf,
    );
    const usable = existing.filter((file) => {
      const others = accessOf(file.url) === "login" ? (openByExam.get(examKeyOf(file)) ?? []) : [];
      return !(["hasPaper", "hasSolution"] as const).every((part) => !file[part] || others.some((other) => other[part]));
    });
    const papers = pairFiles(usable);
    const links = new Set(papers.flatMap(({ paper, solution }) => [paper, solution]));
    const unchecked = [...links].flatMap((url) => (url !== null && !access.has(url) ? [url] : []));
    if (unchecked.length === 0) {
      return papers.map((paper) => {
        const needsLogin = PAPER_LINKS.filter((link) => accessOf(paper[link]) === "login");
        return needsLogin.length > 0 ? { ...paper, needsLogin } : paper;
      });
    }
    await mapConcurrent(unchecked, CONCURRENCY, async (url) => access.set(url, await check(url)));
  }
}

async function papersOfCourses(courses: readonly Course[], siteUrl: string, onLeftOut: OnLeftOut) {
  // Teachers copy their files to each new course, and the newest copy stays the longest.
  const newestFirst = courses.toSorted((a, b) => b.id - a.id);
  const files = await readMost(newestFirst, CONCURRENCY, onLeftOut, async (course) =>
    examFilesOf(await linksOfCourse(course, siteUrl), course),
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
