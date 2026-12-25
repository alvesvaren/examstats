/** Shared HTML link extraction, table/heading context tracking, sitting inference, and access filtering for exam pages. */
import { PAPER_LINKS } from "../../src/domain/exam-papers.ts";
import { accessTo, type Access } from "../http.ts";
import { mapConcurrent } from "../map-concurrent.ts";
import { textOf } from "../plain-text.ts";
import {
  courseCodesIn,
  digitOrderOf,
  isDocument,
  isPractice,
  mentionsExams,
  pairFiles,
  readFileName,
  YEAR_LENGTH,
  type ExamFile,
  type LinkedFile,
} from "./file-name.ts";

export interface FileLink {
  url: string;
  names: readonly string[];
  context: string;
  line: string;
  after?: string;
  year?: string;
  isStudyYear?: boolean;
  column?: string;
}

export const LINK = /<a(\s[^>]*)>(.*?)(?=<\/a|<a\s|<\/?t[dr]\b|<\/li|$)/gis;
export const withoutComments = (html: string) => html.replaceAll(/<!--.*?-->/gs, "");
export const attribute = (tag: string, name: string) =>
  textOf(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag)?.slice(1).find(Boolean) ?? "");
export const canHaveExams = (title: string) => mentionsExams(title) || /(kurs|course)[- ]?pm/i.test(title);

const CONTEXT_LENGTH = 200;
const LINE_START = /<(?:p|li|div|br|h\d|tr)\b/gi;
const LINE_END = /<a\s|<\/?(?:p|li|div|h\d|tr|td)\b|<br/i;
const SOLUTIONS_LINK = /^(<\/a>)?(\s|&nbsp;|,|och|and|<\/?span[^>]*>)*<a\s[^>]*>[^<]*(lös|sol|svar|facit)[^<]*<\/a>/i;
const HEADING = /<(h\d|strong|summary)\b[^>]*>(.*?)<\/\1>/gis;
const YEAR_HEADING = /<(h\d|strong|summary|p|b)\b[^>]*>((?:(?!<\/?\1\b|<a\s).)*)<\/\1>/gis;
const ONLY_YEAR = /^\D*(20\d\d)(\s*[-–/]\s*(?:20\d\d|\d\d?))?\D*$/;
const CANVAS_FILE = /\/courses\/\d+\/files\/\d+/;
const DROPBOX_PDF = /^https:\/\/www\.dropbox\.com\/(s|scl\/fi)\/\w+\/[^/?]+\.pdf(\?|$)/i;
const CHALMERS_PDF = /^https?:\/\/([\w-]+\.)*chalmers\.se\/.*\.pdf$/i;

function fileUrlOf(href: string, siteUrl: string): string | null {
  const url = URL.parse(href, siteUrl);
  if (!url) return null;
  if (url.origin === siteUrl) {
    const path = CANVAS_FILE.exec(url.pathname)?.[0];
    return path ? `${siteUrl}${path}` : null;
  }
  return CHALMERS_PDF.test(url.href) || DROPBOX_PDF.test(url.href) ? url.href : null;
}

function fileNameOf(url: string): string {
  const name = new URL(url).pathname.split("/").at(-1) ?? "";
  try {
    return decodeURIComponent(name).replaceAll("%20", " ");
  } catch {
    return name.replaceAll(/%([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16)));
  }
}

function lastLineOf(html: string): string {
  const lower = html.toLowerCase();
  const row = lower.lastIndexOf("<tr");
  const start = row > lower.lastIndexOf("</tr") ? row : ([...html.matchAll(LINE_START)].at(-1)?.index ?? 0);
  return textOf(html.slice(start));
}

function textAfter(rest: string): string {
  const solutions = SOLUTIONS_LINK.exec(rest)?.[0];
  return textOf((solutions ? rest.slice(solutions.length) : rest).split(LINE_END, 1)[0] ?? "");
}

const spanOf = (cell: string, name: "colspan" | "rowspan") =>
  Math.min(Math.max(Number(attribute(/^<td[^>]*>/i.exec(cell)?.[0] ?? "", name)) || 1, 1), 100);

/** Returns the column header of the table cell containing the link right after `before`. */
function columnOf(before: string): string {
  const table = before.slice(before.toLowerCase().lastIndexOf("<table"));
  if (!/^<table/i.test(table) || /<\/table/i.test(table)) return "";
  const spanLeft: number[] = [];
  const headings: string[] = [];
  let col = -1;
  const rows = table.split(/<tr\b/i).slice(1);
  for (const [rowIdx, row] of rows.entries()) {
    for (let i = 0; i < spanLeft.length; i++) spanLeft[i] = Math.max(0, (spanLeft[i] ?? 0) - 1);
    col = -1;
    for (const part of row.split(/<t[dh]\b/i).slice(1)) {
      const cell = `<td${part}`;
      do col++;
      while (spanLeft[col]);
      const [cs, rs] = [spanOf(cell, "colspan"), spanOf(cell, "rowspan")];
      for (let i = 0; i < cs; i++) {
        spanLeft[col + i] = rs;
        if (rowIdx === 0) headings[col + i] = cell;
      }
    }
  }
  return rows.length > 1 && col >= 0 ? textOf(headings[col] ?? "") : "";
}

/** Extracts candidate exam file links with surrounding context, line text, table column, and year heading. */
export function linksOfText(page: string, title: string, siteUrl: string): FileLink[] {
  const html = withoutComments(page);
  const headings = [...html.matchAll(HEADING)].map((m) => ({ end: m.index + m[0].length, text: textOf(m[2] ?? "") }));
  const sections = [...html.matchAll(YEAR_HEADING)].flatMap((m) => {
    const [all, tag = "", content = ""] = m;
    const text = textOf(content)
      .replaceAll(/\(.*?\)/g, "")
      .trim();
    const [, year, end] = ONLY_YEAR.exec(text) ?? [];
    const isHeading = /20\d\d/.test(text) || (tag.toLowerCase() !== "p" && /[a-zåäö]/i.test(text));
    return year || isHeading ? [{ end: m.index + all.length, year, isStudyYear: Boolean(end) }] : [];
  });
  const visible: FileLink[] = [];
  const empty: FileLink[] = [];
  for (const m of html.matchAll(LINK)) {
    const [, tag = "", content = ""] = m;
    const url = fileUrlOf(attribute(tag, "href"), siteUrl);
    if (!url) continue;
    const before = html.slice(0, m.index);
    const heading = headings.findLast(({ end }) => end <= m.index)?.text ?? "";
    const section = sections.findLast(({ end }) => end <= m.index);
    const names = CANVAS_FILE.test(url) ? [attribute(tag, "title"), textOf(content)] : [fileNameOf(url), textOf(content)];
    const isEmpty = !textOf(content) && !content.includes("<img");
    if (isEmpty && (readFileName(names)?.date.length ?? 0) <= YEAR_LENGTH) continue;
    (isEmpty ? empty : visible).push({
      url,
      names,
      context: `${title} ${heading} ${textOf(before).slice(-CONTEXT_LENGTH)}`,
      line: isEmpty ? "" : lastLineOf(before),
      after: isEmpty ? "" : textAfter(html.slice(m.index + m[0].length)),
      year: section?.year,
      isStudyYear: section?.isStudyYear,
      column: columnOf(before),
    });
  }
  return [...visible, ...empty];
}

const SAYS_NOTHING =
  /^(länk|link|pdf|pdf-file?|file?|bilaga|här|here|förhandsgranska dokumentet|preview the document|(skanna|scan)[ _-].*)?[.:]?$/i;
const WITH_SOLUTIONS = /(?<![a-zåäö])(med|with) (lösning|solution)[a-zåäö]*:?$/i;
const FROM_DAY = /^\s*(från|from|given|den|for|för)(?![a-zåäö])|^\s*[,:]\s*\d\d[.-]?\d\d[.-]?\d\d(?!\d)/i;
const DAY = /(?<!\d)(?:20)?\d\d[.-]?\d\d[.-]?\d\d(?!\d)/;
const SITTING =
  /(ordinarie|(?<![a-z])examens?(?![a-z]))|((?:första|first) (?:om|re-?ex)|omtenta(?:men)?[-_ ]*1(?!\d)|re-?exam(?!(?:ination)?[-_ ]*2(?!\d)))|((?:andra|second) (?:om|re-?ex)|(?:omtenta(?:men)?|re-?exam(?:ination)?)[-_ ]*2(?!\d))|(?<!om|del|re-?)(?:tenta(?:men)?|exam)[-_ ]*([1-3])(?!\d)|omtenta/gi;
const PART = /(?<![a-zåäö])(?:del|part)[-_ ]*([1-9a-d])(?![a-zåäö\d])/i;
const numberOf = ([, ...groups]: RegExpExecArray) => Number(groups.at(-1) ?? groups.findIndex(Boolean) + 1);
const yearsAfter = (date: string, years: number) => String(Number(date.slice(0, YEAR_LENGTH)) + years);

function examOfYear(link: FileLink, names: readonly string[], named: ExamFile | null): ExamFile | null {
  const { line, after = "" } = link;
  if (isPractice(line)) return named;
  const [, yearAfter, endAfter] = (FROM_DAY.test(after) && ONLY_YEAR.exec(after.trim())) || [];
  const year = yearAfter ?? link.year;
  const file = named ?? (year ? readFileName(names, year) : null);
  const own = names.join(" ");
  const last = [...`${own} ${line} ${names.at(-1)}`.matchAll(SITTING)].map(numberOf).at(-1);
  const number = (last === 0 ? Math.max(...[...own.matchAll(SITTING)].map(numberOf), 0) : last) || undefined;
  if (!file || file.date.length !== YEAR_LENGTH || file.kind === "quiz" || !number) return named;
  const isHeadingStudyYear = yearAfter ? Boolean(endAfter) : Boolean(link.isStudyYear);
  const isInHeading = isHeadingStudyYear && year && [0, 1].includes(Number(file.date) - Number(year));
  const studyYearRe = new RegExp(`${file.date}\\s*[-–_:/ ]?\\s*(?:20)?${String(Number(file.date) + 1).slice(2)}(?!\\d)`);
  const isStudyYear = isInHeading || studyYearRe.test(`${own} ${line}`) || /(?<![a-zåäö])ht[- _]?\d\d(?!\d)/i.test(own);
  const part = PART.exec(own)?.[1]?.toUpperCase();
  const variant = part ? `${number} ${part}` : String(number);
  return { ...file, ...(isInHeading && { date: year }), variant, label: variant, sitting: { number, isStudyYear } };
}

/** Resolves exam files from extracted `FileLink`s for a course, disambiguating per-course files and six-digit date order. */
export function examFilesOf(
  links: readonly FileLink[],
  course: { course_code?: string | null; name?: string | null; created_at?: string | null },
): LinkedFile[] {
  const ownCodes = courseCodesIn([course.course_code, course.name].join(" "));
  const linked = links.flatMap((link) => {
    const { url, names: given, context, line, after = "" } = link;
    const telling = given.filter((n) => !SAYS_NOTHING.test(n));
    const names = [...new Set(telling.length > 0 ? telling : [line])].filter((n, _, all) => !all.some((o) => o !== n && o.startsWith(n)));
    if (!isDocument(names[0] ?? "")) return [];
    const read = readFileName(names, line);
    const file =
      read && read.date.length > YEAR_LENGTH
        ? read
        : examOfYear(link, names, (FROM_DAY.test(after) && !DAY.test(line) ? readFileName(names, after) : null) ?? read);
    if (
      !file ||
      (file.date.length === YEAR_LENGTH && !mentionsExams([...names, line].join(" "))) ||
      !mentionsExams([...names, context].join(" "))
    ) {
      return [];
    }
    const codes = [...new Set([...ownCodes, ...courseCodesIn(names.join(", "))])];
    const [named = []] = [names.join(", "), link.column ?? "", line]
      .map((text) => courseCodesIn(text).filter((code) => ownCodes.includes(code)))
      .filter((found) => found.length > 0);
    const said = given.at(-1);
    const isWithSolutions = said && SAYS_NOTHING.test(said) && WITH_SOLUTIONS.test(line.trim());
    return [{ name: names.join(" "), file: isWithSolutions ? { ...file, hasSolution: true } : file, codes, named, url }];
  });

  const hasOwn = (code: string, one: (typeof linked)[number]) =>
    one.named.length > 0 &&
    !one.named.includes(code) &&
    linked.some(
      ({ named, file }) =>
        named.includes(code) &&
        !named.some((other) => one.named.includes(other)) &&
        (["date", "kind", "hasPaper", "hasSolution"] as const).every((k) => file[k] === one.file[k]),
    );
  const files = linked.map((one) => ({ ...one, codes: one.codes.filter((code) => !hasOwn(code, one)) }));
  const latest = course.created_at ? `${yearsAfter(course.created_at, 2)}-02` : "";
  const abandoned = course.created_at && yearsAfter(course.created_at, 5);
  const dated = new Set(files.flatMap(({ file, url }) => (!file.otherDate && file.date.length > YEAR_LENGTH ? [url] : [])));
  const settled = files.filter(({ file, url }) => !file.otherDate || !dated.has(url));

  return [...Map.groupBy(settled, ({ url }) => url.slice(0, url.lastIndexOf("/"))).values()].flatMap((folder) => {
    const isDayFirst = digitOrderOf(folder, latest) === "day";
    return folder.flatMap(({ file, codes, url }) => {
      const { date, otherDate } = file;
      const possible = [date, otherDate].filter((day) => day && !(abandoned && day > abandoned));
      const resolved =
        otherDate && possible.length === 1
          ? { ...file, date: possible[0]!, otherDate: undefined }
          : isDayFirst && otherDate
            ? { ...file, date: otherDate, otherDate: date }
            : file;
      return codes.map((code) => ({ ...resolved, code, url }));
    });
  });
}

const examKeyOf = ({ code, date, kind, variant, label }: LinkedFile) =>
  `${code} ${date} ${kind} ${date.length === YEAR_LENGTH ? label : (variant ?? "")}`;

/** Pairs `linked` files and probes link access, preferring open links over login-gated ones and dropping gone links. */
export async function papersWithAccess(linked: readonly LinkedFile[], check: (url: string) => Promise<Access> = accessTo, concurrency = 3) {
  const sameFile = Map.groupBy(linked, ({ code, url }) => `${code} ${url}`);
  const files = linked.filter(
    ({ code, url, date, sitting, hasPaper, hasSolution }) =>
      !((sitting ?? (hasPaper && hasSolution)) && date.length === YEAR_LENGTH) ||
      !sameFile.get(`${code} ${url}`)?.some((o) => o.date.length > YEAR_LENGTH && (sitting ?? o.date.startsWith(date))),
  );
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
    const unchecked = [...new Set(papers.flatMap(({ paper, solution }) => [paper, solution]))].flatMap((url) =>
      url !== null && !access.has(url) ? [url] : [],
    );
    if (!unchecked.length) {
      return papers.map((paper) => {
        const needsLogin = PAPER_LINKS.filter((link) => accessOf(paper[link]) === "login");
        return needsLogin.length > 0 ? { ...paper, needsLogin } : paper;
      });
    }
    await mapConcurrent(unchecked, concurrency, async (url) => access.set(url, await check(url)));
  }
}
