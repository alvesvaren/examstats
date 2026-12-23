/**
 * Reads what an exam's file name says. Student archives name files by hand, such as "230405_lös+tes.pdf",
 * "KBT192 Exam 2020-10-27 w solutions.pdf" and "Exam ACE130_January 4, 2024.pdf".
 */
import { z } from "zod";
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

export interface ExamFile {
  /** A day, or only a month or year when the name has no more. */
  date: string;
  kind: SourcedPaper["kind"];
  hasPaper: boolean;
  hasSolution: boolean;
  /** What is left of the name without its words for exams and solutions, or its number and term, which tells exams of the same year apart. */
  label?: string;
  /** Tells exams of the same day apart, such as "fm" and "em" or "A" and "B". */
  variant?: string;
}

/** The part of a date that can be true: "2025-02-30" is only "2025-02", and "2025-13-01" only "2025". */
export function knownDate(year: string, month = "", day = ""): string {
  if (!/^(0[1-9]|1[0-2])$/.test(month)) return year;
  const date = `${year}-${month}-${day}`;
  return z.iso.date().safeParse(date).success ? date : `${year}-${month}`;
}

/** Whole names and abbreviations only, since "marked" and "separate" also start like months. */
const MONTHS = [
  "jan(?:uari|uary)?",
  "feb(?:ruari|ruary)?",
  "mar(?:s|ch)?",
  "apr(?:il?)?",
  "ma[jy]",
  "jun[ie]?",
  "jul[iy]?",
  "aug(?:usti|ust)?",
  "sept?(?:ember)?",
  "o[ck]t(?:ober)?",
  "nov(?:ember)?",
  "dec(?:ember)?",
];
/** A month stands alone or right after a word for exam, as in "tentaokt21". */
const NAMED_MONTH = `(?<![a-zåäö](?<!tenta|exam))(${MONTHS.join("|")})(?![a-zåäö])`;
/** One digit between a word and a space numbers the exam, as in "tenta1 mars 2023", but "tenta5juni2018" has a day. */
const DAY_BEFORE_NAME = "(?<!\\d)(\\d\\d|(?<![a-zåäö])\\d|\\d(?=[a-z]))";
const SWEDISH_MONTH = "(?<![a-zåäö])(januari|februari|mars|maj|juni|juli|augusti|oktober)";
const ANY_MONTH = new RegExp(NAMED_MONTH, "g");
const MONTH = "(0[1-9]|1[0-2])";
const DAY = "(0[1-9]|[12]\\d|3[01])";
const YEAR = "(20\\d\\d)";
const pattern = (text: string) => new RegExp(`(?<!\\d)${text}(?!\\d)`);

const twoDigits = (number: string) => number.padStart(2, "0");
const monthNumber = (name: string) => twoDigits(String(MONTHS.findIndex((month) => new RegExp(`^${month}`).test(name)) + 1));

/** The ways to write a date, the least ambiguous first, each with how to read its groups. */
const DATES: readonly (readonly [RegExp, (...groups: string[]) => string])[] = [
  // "200112xx" is December 2001.
  [pattern(`${YEAR}${MONTH}xx`), (year, month) => knownDate(year, month)],
  [pattern(`${YEAR}[-_. ]?${MONTH}[-_. ]?${DAY}`), (year, month, day) => knownDate(year, month, day)],
  [pattern(`${YEAR}[-_](0?[1-9]|1[0-2])[-_](\\d\\d?)`), (year, month, day) => knownDate(year, twoDigits(month), twoDigits(day))],
  [pattern(`(\\d\\d?)/(\\d\\d?)[- ]${YEAR}`), (day, month, year) => knownDate(year, twoDigits(month), twoDigits(day))],
  [pattern(`${DAY}[-_. ]?${MONTH}[-_. ]?${YEAR}`), (day, month, year) => knownDate(year, month, day)],
  [pattern(`${MONTH}[-_]${DAY}[-_]${YEAR}`), (month, day, year) => knownDate(year, month, day)],
  [pattern(`${NAMED_MONTH}[-_ ]?(\\d\\d?),?[-_ ]${YEAR}`), (month, day, year) => knownDate(year, monthNumber(month), twoDigits(day))],
  [
    new RegExp(`${DAY_BEFORE_NAME}[-_ ]?(${MONTHS.join("|")}),?[-_ ]?${YEAR}(?!\\d)`),
    (day, month, year) => knownDate(year, monthNumber(month), twoDigits(day)),
  ],
  [
    new RegExp(`(?<!\\d)${YEAR}[-_ ]?(${MONTHS.join("|")})(?![a-zåäö])[-_ ]?(\\d\\d?)?(?!\\d)`),
    (year, month, day = "") => knownDate(year, monthNumber(month), twoDigits(day)),
  ],
  [pattern(`${YEAR}[-_ ]${MONTH}`), (year, month) => knownDate(year, month)],
  [pattern(`(\\d\\d)[-_. ]?${MONTH}[-_. ]?${DAY}`), (year, month, day) => knownDate(`20${year}`, month, day)],
  [pattern(`${DAY}[-_. ]?${MONTH}[-_. ]?(\\d\\d)`), (day, month, year) => knownDate(`20${year}`, month, day)],
  [pattern(`${NAMED_MONTH}[-_ ]?${YEAR}`), (month, year) => knownDate(year, monthNumber(month))],
  [pattern(`${NAMED_MONTH}(\\d\\d)`), (month, year) => knownDate(`20${year}`, monthNumber(month))],
  [
    new RegExp(`(?<!\\d)(\\d\\d)[-_ ]?(${MONTHS.join("|")})[-_ ]?(\\d\\d)(?![\\d.:])`),
    (day, month, year) => knownDate(`20${year}`, monthNumber(month), day),
  ],
  // An English month before a number can also be a day.
  [pattern(`${SWEDISH_MONTH} (\\d\\d)(?![.:])`), (month, year) => knownDate(`20${year}`, monthNumber(month))],
  [pattern(YEAR), (year) => knownDate(year)],
];

const EXTENSION = /(\.(pdf|docx?|png|html?))+$/;
/** Any other kind of file, such as a recording of a teacher who solves an exam. */
const OTHER_EXTENSION = /\.[a-z][a-z0-9]{0,4}$/;
/** The number that a browser or Drive gives a copy. */
const COPY = /\s*(\(\d+\)|- kopia)$|^(copy|kopia) (of|av) /g;
/** macOS adds a file like "._Exam.pdf" beside each real one. */
const HIDDEN = /^\._/;
const COURSE_CODE = /(?<![a-zåäö])[a-z]{3}[ -]?\d{3}(?!\d)/g;
/** Practice material, and files with only a part of an exam. Courses are about modelling, statistics and project management. */
const NOT_AN_EXAM =
  /exemp(?!el på l)|exercise|example|övn|ovn|demo(?!gra|kra)|fiktiv|model(?!ing|ling|ler)|träning|practice|formel|uppg\d|rekommend|sortering|underlag|assignment|proje[ck]t(?![-_ ]?(led|manag|ekonom|plan|styr|org))|labb?(?![a-z])|workshop|examens|instudering|fig(?![a-z])|figur|topics|sample|samling|presentation|protokoll|typtent|resultat|results|(?<!mat\w*[-_ ])statisti|granskning|genomgång|minnesanteck|kandidat|expectation|räkning|examinat|student[-_ ]*(answer|svar)|fel facit/;
/** The solutions or formulas that a file says it lacks or comes with, which are no reason to take it for something else. */
const ASIDE = /(without|utan|no)[-_ ]*(lös|los|l_s|svar|facit|sol|ans)[a-zåäö]*|(med|with|and|och|inkl)[-_ ]*formel[-_ ]?[a-zåäö]*/g;
const SOLUTION =
  /(l(ö|oe|o|_|o_)?sn(ing)?|solution|(?<![a-z])soln?s?(?![a-z])|(?<![a-z])l[öo]s(?![a-zåäö])|svar|facit|(?<![a-z])ans(?=wer|[^a-z]|$))[a-zåäö]*/g;
const EXAM = /tenta|(?<![a-z])tnta?|(?<![a-z])tes(en)?(?![a-z])|these|exam|problem|uppgifter|frågor|(?<![a-z])test(?![a-z])|dugga|quiz/;
const EXAM_WORDS = new RegExp(`(${EXAM.source})(men)?`, "g");
const QUIZ = /dugga|quiz/;
/** "Lösningar och svar", which are both solutions. */
const SOLUTIONS_AND_ANSWERS =
  /((?:lös|solution|svar|answer|facit)[a-zåäö]*)[-_ ]*(?:och|and|&|\+)[-_ ]*(?=lös|solution|svar|answer|facit)/g;
/** Says that the solutions come along with the exam: "tes+lös", "med svar", "w solutions". */
const TOGETHER =
  /[+&]|(?<![a-z])(med|with|w|inkl|inklusive|incl|including|and|och)[-_. ]*((short|full|kortfattade|fullständiga|exempel på)[-_ ])?(lös|los|l_s|svar|facit|sol|ans)|tes[_ ]facit|i tesen/;
/** What tells exams of the same day apart: half a day, a part, or a letter, as in "Tenta B" and "251002_b". */
const VARIANTS = [
  /(?<![a-zåäö])(fm|em)(?![a-zåäö])/,
  /(?:del|part|version|variant)[-_ ]*([1-9a-d])(?![a-zåäö\d])/,
  /(?:tenta(?:men)?|exam|tes|dugga|quiz)[-_ ]*([a-d])(?![a-zåäö\d])/,
  /\d{6}[-_ ]?([a-d])(?![a-zåäö\d])/,
];
/** "tenta1 mars 2023". Teachers also number a whole list of exams, so the number only counts when the day is unknown. */
const NUMBERED = new RegExp(`(?:tenta(?:men)?|exam|tes|dugga|quiz)[-_ ]*([1-9])(?![-_./ ]*\\d{1,2}(?!\\d))(?![a-zåäö\\d])`);
/** A folder of notes or exercises, where a file named by its date is no exam. */
const NOTES = /anteckning|föreläsning|övning|sammanfattning|lecture|exercise|labb/i;

/**
 * The exams among `files` in the folder at `path` of an archive with a folder per course. A file counts for the courses
 * in its own name and in the nearest folder that names one.
 */
export function examFilesIn(files: readonly { name: string; url: string }[], path: readonly string[]): LinkedFile[] {
  const kindOfFolder = path.findLast((folder) => NOTES.test(folder) || mentionsExams(folder)) ?? "";
  const folderCodes = path.map(courseCodesIn).findLast((codes) => codes.length > 0) ?? [];
  return files.flatMap(({ name, url }) => {
    const file = readFileName(name);
    if (!file || (NOTES.test(kindOfFolder) && !mentionsExams(name))) return [];
    return [...new Set([...folderCodes, ...courseCodesIn(name)])].map((code) => ({ ...file, code, url }));
  });
}

/** The length of a date that is only a year. */
export const YEAR_LENGTH = 4;
/** The length of a date with its day. */
const DAY_LENGTH = 10;

/** Whether `text`, such as a heading over a list of files, is about exams. */
export const mentionsExams = (text: string) => /tent(a|or)|(?<![a-z])tes(en)?(?![a-z])|exam(?!ens|in|pl)|dugg/i.test(text);

/** An archive's own short name of a course, such as "SAT_231027.pdf". */
const MAX_SHORT_NAME = 4;

/** The first date that `name` can be read as, up to today, so "291024" is 2024-10-29 and not 2029-10-24. */
function dateOf(name: string): string | undefined {
  const today = new Date().toISOString();
  return DATES.map(([regex, read]) => {
    const match = regex.exec(name);
    return match && read(...match.slice(1));
  }).find((date): date is string => Boolean(date && date <= today));
}

/** The date in `text`, unless it has several and so does not say which one counts. */
export function onlyDateIn(text: string): string | undefined {
  const years = text.match(/(?<!\d)(20\d\d|\d{6}|\d{8})(?!\d)/g) ?? [];
  return years.length === 1 ? dateOf(text.toLowerCase()) : undefined;
}

/** Whether a file with this name can be a paper, and not a recording or a program. */
export const isDocument = (fileName: string) => !OTHER_EXTENSION.test(fileName.trim().toLowerCase().replace(EXTENSION, ""));

/** What `fileName` says of an exam, or null when it names no date or something other than an exam. */
export function readFileName(fileName: string): ExamFile | null {
  const name = fileName
    .normalize("NFC")
    .trim()
    .replaceAll(/(?<=[a-zåäö])(?=[A-ZÅÄÖ])/g, " ")
    .toLowerCase()
    .replace(EXTENSION, "")
    .replaceAll(COPY, "")
    .replaceAll(COURSE_CODE, " ")
    .replaceAll(ASIDE, " ")
    .replaceAll(SOLUTIONS_AND_ANSWERS, "$1 ");
  // "june_solns_2022" has a word inside its date.
  const joined = name.replaceAll(SOLUTION, "").replaceAll(/[-_ ]+/g, " ");
  const found = dateOf(name);
  const date = found?.length === YEAR_LENGTH ? dateOf(joined) : found;
  if (HIDDEN.test(fileName) || OTHER_EXTENSION.test(name) || !date || NOT_AN_EXAM.test(name)) return null;
  const hasSolution = name.search(SOLUTION) >= 0;
  // The archives keep a folder of exams per course, so a name of only a date is an exam.
  const isExam = EXAM.test(name) || name.replaceAll(ANY_MONTH, "").replaceAll(/[^a-zåäö]/g, "").length <= MAX_SHORT_NAME;
  if (!isExam && !hasSolution) return null;
  const words = name
    .replaceAll(SOLUTION, "")
    .replaceAll(EXAM_WORDS, "")
    .replaceAll(/(?<![a-zåäö])(to|for|of|till|för|av)(?![a-zåäö])/g, "")
    .replaceAll(/[^a-zåäö\d]/g, "");
  const variants = date.length === DAY_LENGTH ? VARIANTS : [...VARIANTS, NUMBERED];
  const variant = variants.map((regex) => regex.exec(name)?.[1]?.toUpperCase()).find(Boolean);
  // A number and the term say more than the other words, which differ between an exam and its solutions.
  const label = variant ? `${variant} ${/(?<![a-zåäö])[vh]t/.exec(name)?.[0] ?? ""}` : words;
  return {
    date,
    label,
    ...(variant && { variant }),
    kind: QUIZ.test(name) ? "quiz" : "exam",
    hasPaper: !hasSolution || TOGETHER.test(name),
    hasSolution,
  };
}

/** Every course code in `text`, such as "BOM325" and "BOM370" in "BOM325_BOM370 Hydrogeologi". */
export const courseCodesIn = (text: string) => [
  ...new Set(
    [...text.matchAll(/(?<![A-Za-z])([A-Za-z]{3})[ -]?(\d{3})(?!\d)/g)].map(([, letters, digits]) => `${letters!.toUpperCase()}${digits}`),
  ),
];

export interface LinkedFile extends ExamFile {
  code: string;
  url: string;
}

/**
 * One paper per exam, with its solutions when they are in a file of their own. A file with both is used for what no
 * other file has, and solutions without their exam are kept, since they often repeat the problems.
 */
export const pairFiles = (files: readonly LinkedFile[]): Omit<SourcedPaper, "source">[] =>
  [...Map.groupBy(files, ({ code, date, kind }) => `${code} ${date} ${kind}`).values()].flatMap((sameDate) => {
    const isYear = sameDate[0]!.date.length === YEAR_LENGTH;
    // Archives number exams in different ways, so the variant only counts when there are several to tell apart.
    // Solutions in several parts can belong to one exam, so the papers decide when there are any.
    const papers = sameDate.filter(({ hasPaper }) => hasPaper);
    const hasVariants = new Set((papers.length > 0 ? papers : sameDate).flatMap(({ variant }) => variant ?? [])).size > 1;
    const exams = [...Map.groupBy(sameDate, ({ label, variant }) => (isYear ? label : hasVariants && variant)).values()];
    return exams.map((same) => {
      const { code, date, kind, variant } = same[0]!;
      const urlOf = (hasPaper: boolean, hasSolution: boolean) =>
        same.find((file) => file.hasPaper === hasPaper && file.hasSolution === hasSolution)?.url;
      const both = urlOf(true, true);
      const solution = urlOf(false, true);
      return {
        code,
        date,
        kind,
        ...(hasVariants && variant && { variant }),
        paper: urlOf(true, false) ?? both ?? null,
        solution: solution ?? both ?? null,
      };
    });
  });
