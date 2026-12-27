/**
 * Reads what an exam's file name says. Student archives name files by hand, such as "230405_lös+tes.pdf",
 * "KBT192 Exam 2020-10-27 w solutions.pdf" and "Exam ACE130_January 4, 2024.pdf".
 */
import { z } from "zod";
import { isMock, type MockKind, type RealKind, type SourcedPaper } from "../../src/domain/exam-papers.ts";

export interface ExamFile {
  /** A day, or only a month or year when the name has no more. */
  date: string;
  /** The day that the same six digits give the other way around, when nothing in the name tells: "180820". */
  otherDate?: string;
  kind: RealKind;
  hasPaper: boolean;
  hasSolution: boolean;
  /** Which of its year's exams it is, when only the year is known. */
  sitting?: SourcedPaper["sitting"];
  /** What is left of the name without its words for exams and solutions, or its number and term, which tells exams of the same year apart. */
  label?: string;
  /** Tells exams of the same day apart, such as "fm" and "em" or "A" and "B". */
  variant?: string;
}

/** A mock exam or a mock quiz, which a teacher wrote for practice and nobody has sat. */
export interface MockFile {
  /** The day, month or year that its names say, or null when they say none. `pairFiles` keeps only the year when that tells it apart. */
  date: string | null;
  kind: MockKind;
  hasPaper: boolean;
  hasSolution: boolean;
  /** Its number, as in "1" and "2A". */
  variant?: string;
  /** Whether only the line before its link names it, as in "Övningstenta med lösningar". */
  isOnLine?: true;
  /** Whether its names say that it lacks the solutions, as in "tenta 1 w/o answers". Another copy then has them. */
  isWithoutSolution?: true;
  otherDate?: never;
  sitting?: never;
}

const pad = (value: string) => (/^\d$/.test(value) ? `0${value}` : value);

/** The part of a date that can be true: "2025-02-30" is only "2025-02", and "2025-13-01" only "2025". */
export function knownDate(year: string, month = "", day = ""): string {
  const paddedMonth = pad(month);
  if (!/^(0[1-9]|1[0-2])$/.test(paddedMonth)) return year;
  const date = `${year}-${paddedMonth}-${pad(day)}`;
  return z.iso.date().safeParse(date).success ? date : `${year}-${paddedMonth}`;
}

/** Whole names and abbreviations only, since "marked" and "separate" also start like months. */
const MONTHS = [
  "jan(?:uari|uary)?|jnauary",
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
const MONTH_RES = MONTHS.map((month) => new RegExp(`^${month}`));
const MONTH_NAMES = MONTHS.join("|");
/** A month or a course code stands alone or right after a word for an exam or its solutions, as in "tentaokt21" and "solutionstmv138". */
const AFTER_WORD = "(?<![a-zåäö](?<!tent|tenta|tentamen|exam|svar|lösning|lösningar|solution|solutions))";
const NAMED_MONTH = `${AFTER_WORD}(?<mn>${MONTH_NAMES})(?![a-zåäö])`;
/** A number between a word and a space is no day, as in "tenta1 mars 2023", but "tenta5juni2018" has one. */
const DAY_BEFORE_NAME = "(?<!\\d)(?<d>(?<![a-zåäö])\\d\\d?|\\d\\d?(?=[a-z]))";
const SWEDISH_MONTH = "(?<![a-zåäö])(?<mn>januari|februari|mars|maj|juni|juli|augusti|oktober)";
const ANY_MONTH = new RegExp(`${AFTER_WORD}(?:${MONTH_NAMES})(?![a-zåäö])`, "g");
const MONTH = "(?<m>0[1-9]|1[0-2])";
const DAY = "(?<d>0[1-9]|[12]\\d|3[01])";
const YEAR = "(?<y>20\\d\\d)";
const pattern = (text: string) => new RegExp(`(?<!\\d)${text}(?!\\d)`);

/** A month with only the last two digits of its year, as in "29 oktober 26". */
const MONTHS_WITH_YEAR = new RegExp(`(?<![a-zåäö])(?:${MONTH_NAMES}) ?\\d\\d(?![\\d.:]|-\\d\\d)`, "g");

const monthNumber = (name: string) => String(MONTH_RES.findIndex((regex) => regex.test(name)) + 1);

/** The ways to write a date, the least ambiguous first of those that say as much, using named groups (`y`/`yy`, `m`/`mn`, `d`). */
const DATES: readonly RegExp[] = [
  pattern(`${YEAR}[-_. ]?${MONTH}[-_. ]?${DAY}`),
  pattern(`${YEAR}\\.${DAY}\\.${MONTH}`),
  pattern(`${YEAR}[-_](?<m>0?[1-9]|1[0-2])[-_](?<d>\\d\\d?)`),
  pattern(`(?<d>\\d\\d?)/(?<m>\\d\\d?)[-/ ]${YEAR}`),
  pattern(`${DAY}[-_. ]?${MONTH}[-_. ]?${YEAR}`),
  pattern(`(?<d>[1-9])${MONTH}${YEAR}`),
  pattern(`${MONTH}[-_]${DAY}[-_]${YEAR}`),
  pattern(`${NAMED_MONTH}[-_ ]?(?<d>\\d\\d?)(?:st|nd|rd|th)?[-_, ]{1,3}${YEAR}`),
  new RegExp(`${DAY_BEFORE_NAME}[-_ ]?(?<mn>${MONTH_NAMES}),?[-_ ]?${YEAR}(?!\\d)`),
  new RegExp(`(?<!\\d)${YEAR}[-_ ]?(?<mn>${MONTH_NAMES})(?![a-zåäö])[-_ ]?(?<d>\\d\\d?)?(?!\\d)`),
  pattern(`${YEAR}[-_ ]${MONTH}`),
  // Dots are for dates with the day first.
  pattern(`${DAY}\\.${MONTH}\\.(?<yy>\\d\\d)`),
  // The same separator twice, since "2012-10" is no day in 2020.
  pattern(`(?<yy>\\d\\d)(?<sep>[-_. ]?)${MONTH}\\k<sep>${DAY}`),
  pattern(`${DAY}(?<sep>[-_. ]?)${MONTH}\\k<sep>(?<yy>\\d\\d)`),
  pattern(`${YEAR}${MONTH}`),
  pattern(`${NAMED_MONTH}[-_ ]?${YEAR}`),
  pattern(`${NAMED_MONTH}(?<yy>\\d\\d)`),
  new RegExp(`${DAY_BEFORE_NAME}[-_ ]?(?<mn>${MONTH_NAMES})[-_ ]?(?<yy>\\d\\d)(?![\\d.:]|-\\d\\d)`),
  // An English month before a number can also be a day.
  pattern(`${SWEDISH_MONTH} (?<yy>\\d\\d)(?![.:])`),
  // Beside a Swedish word for the exam or its solutions, a two-digit number after it is a year.
  new RegExp(
    `(?!.*(?<!\\d)20\\d\\d(?!\\d))(?=.*(?:tent|svar|l(?:ö|oe?)s|facit|(?<![a-z])tes(?![a-z])))^.*${NAMED_MONTH}[-_ ](?<yy>1[5-9]|2\\d)(?![\\d.:/])`,
  ),
  // "Tentamen_2508" is of August 2025. From 2021 on, four such digits are no year.
  /(?:tenta(?:men)?|exam|lös[a-zåäö]*|solutions?|facit)[-_ ]?(?<yy>2[1-9])(?<m>0[1-9]|1[0-2])(?!\d)/,
  pattern(YEAR),
];

const readDateGroups = ({ y, yy, m, mn, d }: Record<string, string | undefined>) => knownDate(y ?? `20${yy}`, mn ? monthNumber(mn) : m, d);

const EXTENSION = /(\.(pdf|docx?|png|html?))+$/;
/** Any other kind of file, such as a recording of a teacher who solves an exam. */
const OTHER_EXTENSION = /\.[a-z][a-z0-9]{0,4}$/;
/** The number that a browser or Drive gives a copy. */
const COPY = /\s*(\(\d+\)|- kopia)$|^(copy|kopia) (of|av) /g;
/** macOS adds a file like "._Exam.pdf" beside each real one. */
const HIDDEN = /^\._/;
/** A date can follow at once, as in "KOK081240529". */
const COURSE_CODE = new RegExp(`${AFTER_WORD}([a-z]{3})[ -]?(\\d{3})(?=(?:20\\d\\d|\\d{6}|\\d{8})?(?!\\d))`, "gi");
/** "2020-2021" is an academic year, and starts with the year of its exams. */
const YEARS = /(20\d\d)[-–](20\d\d)(?!\d)/g;
/** Practice material, and files with only a part of an exam. Courses are about modelling, statistics and project management. */
const NOT_AN_EXAM =
  /exemp(?!el på l)|prov(tenta|dugga)|typ(tent|dugg)|(?<![a-z])((prov|test)[-_ ]*|ex[-_ ]+)(tent|tnt|dugg|exam)|(?<![a-z])ex(tnt|dugg)|(tentamens|exam)beskrivning|(exam|tenta(men)?)[-_ ]*types|pm[-_ ]*tenta|adressavkodning|assemblerprogrammering|begrepp|bevis[-_ ]?sats|sant[-_ ]*falskt|schema|(?<!ans[-_ ])sammanfattning|repetit|^svar(are| till)[-_ ]*uppg|slides|pictures|mock(?![a-z])|exercise|example|datx\d|problem\d+re-?exam|tentaplugg|(?<![a-z])(kap(itel)?[-_ ]*\d|vecka|homework)|(exam|tenta(mens?)?)[-_ ]*regler|till[-_ ]*extra|l[äa]sanvisn|övn|ovn|demo(?!gra|kra)|fiktiv|model(?!ing|ling|ler|[-_ ]*sol)|tr[äa]ning|practice|formel|formula|blankett|(?<![a-z])cover|kriteri|(exam|tenta(men)?)[-_ ]*info|instruktion|teorilista|summary|uppg\d|rekommend|sortering|underlag|assignment|proje[ck]t(?![-_ ]?(led|manag|ekonom|plan|styr|org))|labb?(?![a-z])|workshop|examens(?![-_ ]*(thes|with))|instudering|fig(?![a-z])|figur|topics|sample|samling|presentation|protokoll|resultat|results|(tenta(mens?)?|exam)[-_ ]*statisti|statisti(k|cs)[-_ ]*(för|for|från|of|over)|granskning|genomgång|anteckn|kandidat|expectation|(?<!be)räkning|(?<!re-?)examinat|student|(?<![a-z])ss?\d\d(?!\d)|fel facit|(?<![a-z])(personal|rep)(?![a-z])/;
/** Only in a file's own name, since teachers also call a real exam from an earlier year a trial exam. */
const TRIAL_EXAM = /(?<![a-z])trial[-_ ]*exam/;
/** The year that starts a name such as "15-exam-sol.pdf". */
const YEAR_BEFORE_EXAM = /^(1\d|2\d)[-_ ](?:re-?)?(?:exam|tenta)/;
/** Says that the date of a line is not that of its exam, as in "Dec 10: went through last year's exam". */
const LAST_YEARS = /last year|förra året/i;
/** Says that a file lacks the solutions, as in "utan facit" and "w/o answers". */
const WITHOUT_SOLUTION = /(without|w\/o|utan|inga|ingen|ej|no)[-_ ]*(lös|los|l_s|svar|facit|sol|ans)[a-zåäö]*/;
/** The solutions or formulas that a file says it lacks or comes with, which are no reason to take it for something else. */
const ASIDE = new RegExp(`${WITHOUT_SOLUTION.source}|(med|with|and|och|inkl)[-_ ]*form(el|ul)[-_ ]?[a-zåäö]*`, "g");
const SOLUTION =
  /(l(ö|oe|o|_|o_)?sn(ing)?|solution|(?<![a-z])soln?s?(?![a-z])|(?<![a-z])l(ö|oe?)s(?![a-zåäö])|(?<![a-z])lsgt?(?![a-z])|(?<!un)solved|rättningsmall|svar|facit|(?<![a-z])ans(?=wer|[^a-z]|$))[a-zåäö]*/g;
const EXAM =
  /tenta|(?<![a-z])tnta?|(?<![a-z])tes(en)?(?![a-z])|these|exam|problem|uppgifter|frågor|(?<![a-z])test(?![a-z])|dugg(a|or)|quiz|(?<![a-z])(ex|inspera)[-_ ]final/;
const EXAM_WORDS = new RegExp(`(${EXAM.source})(men)?`, "g");
const QUIZ = /dugg(a|or)|quiz/;
/** "Lösningar och svar", which are both solutions. */
const SOLUTIONS_AND_ANSWERS =
  /((?:lös|solution|svar|answer|facit)[a-zåäö]*)[-_ ]*(?:och|and|&|\+)[-_ ]*(?=lös|solution|svar|answer|facit)/g;
/** Says that the solutions come along with the exam: "tes+lös", "med svar", "w solutions". */
const TOGETHER =
  /[+&]|(?<![a-z])(med|with|w|inkl|inklusive|incl|including|and|och)[-_. ]*((short|full|kortfattade|fullständiga|exempel på)[-_ ])?(lös|los|l_s|svar|facit|sol|ans)|tes[_ ]facit|i tesen/;
/** What tells exams of the same day apart: half a day, a part, or a letter, as in "Tenta B" and "251002_b". */
const VARIANTS = [
  /(?<![a-zåäö])(fm|em)(?![a-zåäö])/,
  /(?<![a-zåäö])(ba|bf)(?![a-zåäö])/,
  /(?<![a-zåäö])(kemi|fysik|teori|theory|problem)(?:s|del)?(?![a-zåäö])/,
  /(?:del|part|version|variant)[-_ ]*([1-9a-d])(?![a-zåäö\d])/,
  /(?:tenta(?:men)?|exam|tes|dugga|quiz)[-_ ]*([a-d])(?![a-zåäö\d])/,
  /\d{6}[-_ ]?([a-d])(?![a-zåäö\d])/,
];
/** "tenta1 mars 2023". Teachers also number a whole list of exams, so the number only counts when the day is unknown. */
const NUMBERED = /(?:tenta(?:men)?|exam|tes|dugga|quiz)[-_ ]*([1-9])(?![-_./ ]*\d{1,2}(?!\d))(?![a-zåäö\d])/;
/** "fm" is shown as "FM", and "kemi" as "Kemi". */
const variantName = (text: string) => (text.length <= 2 ? text.toUpperCase() : `${text[0]!.toUpperCase()}${text.slice(1)}`);
/** A folder of notes or exercises, where a file named by its date is no exam. */
const NOTES = /anteckning|föreläsning|övning|sammanfattning|lecture|exercise|labb/i;

interface NamedFile {
  name: string;
  file: Pick<ExamFile, "date" | "otherDate"> | null;
}

/**
 * Whether the names in `folder` have the year or the day first in their six digits, when at least three in four of those
 * that can only mean one day agree. A name also only means one day when the other is after `latest`.
 */
export function digitOrderOf(folder: readonly NamedFile[], latest = ""): "year" | "day" | null {
  const orders = folder.flatMap(({ name, file }) => {
    const days = sixDigitDaysIn(name);
    if (!file || !days || days.yearFirst === days.dayFirst) return [];
    const possible = file.otherDate ? [file.date, file.otherDate].filter((day) => day <= latest) : [file.date];
    if (possible.length !== 1) return [];
    if (possible[0] === days.yearFirst) return ["year" as const];
    return possible[0] === days.dayFirst ? ["day" as const] : [];
  });
  const [order] = (["year", "day"] as const).filter((one) => orders.filter((other) => other === one).length >= orders.length * 0.75);
  return orders.length > 0 ? (order ?? null) : null;
}

/**
 * The exams among `files` in the folder at `path` of an archive with a folder per course. A file counts for the courses
 * in its own name and in the nearest folder that names one.
 */
export function examFilesIn(files: readonly { name: string; url: string }[], path: readonly string[]): LinkedPaper[] {
  const kindOfFolder = path.findLast((folder) => NOTES.test(folder) || mentionsExams(folder)) ?? "";
  const folderCodes = path.map(courseCodesIn).findLast((codes) => codes.length > 0) ?? [];
  const read = files.map(({ name, url }) => ({ name, url, file: readFileName([name]) }));
  const hasYearFirst = digitOrderOf(read) === "year";
  const codesOf = (name: string) => [...new Set([...folderCodes, ...courseCodesIn(name)])];
  return read.flatMap(({ name, url, file }): LinkedPaper[] => {
    if (!file) {
      const mock = readMockName([name]);
      return mock ? codesOf(name).map((code) => ({ ...mock, code, url, page: path.join("/") })) : [];
    }
    if (NOTES.test(kindOfFolder) && !mentionsExams(name)) return [];
    return codesOf(name).map((code) => ({
      ...file,
      ...(hasYearFirst && { otherDate: undefined }),
      code,
      url,
    }));
  });
}

/** The length of a date that is only a year. */
export const YEAR_LENGTH = 4;
/** The length of a date with its month but no day. */
const MONTH_LENGTH = 7;
/** The length of a date with its day. */
const DAY_LENGTH = 10;

/** Whether `text`, such as a heading over a list of files, is about exams. */
export const mentionsExams = (text: string) => /tent(a|or)|(?<![a-z])tes(en)?(?![a-z])|exam(?!ens|in|pl)|re-?exam|dugg/i.test(text);

/** An archive's own short name of a course, such as "SAT_231027.pdf". */
const MAX_SHORT_NAME = 4;

/** The dates that `text` can be read as, up to today and with those that say the most first. */
function datesIn(text: string): string[] {
  const today = new Date().toISOString();
  return DATES.flatMap((regex) => {
    const groups = regex.exec(text)?.groups;
    const date = groups && readDateGroups(groups);
    return date && date <= today ? [date] : [];
  }).toSorted((a, b) => b.length - a.length);
}

/**
 * `day` in the year of `month`, when they are the same month of different years. One of them is then wrong, as in
 * "Tentamen_2025_january.pdf" beside "Exam 17/1/2026", and the results tell which.
 */
function inYearOf(month: string | undefined, day: string): string | undefined {
  if (month?.length !== MONTH_LENGTH || day.length !== DAY_LENGTH || day.startsWith(month)) return undefined;
  const moved = knownDate(month.slice(0, YEAR_LENGTH), day.slice(5, 7), day.slice(8));
  // The month of "2021_January14" can also be read as of 2014, and a leap day has no other year.
  const isDay = month.slice(2, YEAR_LENGTH) === day.slice(8);
  return !isDay && moved.length === DAY_LENGTH && moved.startsWith(month) ? moved : undefined;
}

/** Six digits in a row, which can start with the year or the day. */
const SIX_DIGITS = /(?<!\d)(\d\d)(\d\d)(\d\d)(?!\d)/g;

/** The two days that the first six digits in `text` that are a day can mean, the one with the year first before the other. */
function sixDigitDaysIn(text: string): { yearFirst: string; dayFirst: string } | undefined {
  // "tmv142186_tenta210315" has the numbers of two courses before its date.
  return [...text.matchAll(SIX_DIGITS)]
    .map(([, first = "", month, last = ""]) => ({
      yearFirst: knownDate(`20${first}`, month, last),
      dayFirst: knownDate(`20${last}`, month, first),
    }))
    .find(({ yearFirst, dayFirst }) => yearFirst.length === DAY_LENGTH || dayFirst.length === DAY_LENGTH);
}

/** The year of the term in `text`, such as "HT25" and "H23". "v44" is a week. */
function termYearIn(text: string): string | undefined {
  const term = /(?<![a-z])(?:[hv]t[- _]?|[hv](?=2))(\d\d)(?!\d)/.exec(text)?.[1];
  return term && `20${term}`;
}

/**
 * The date that `names` give together. A name with only a month or a year picks between the days that another can mean,
 * so "tenta201011.pdf" beside "Oktober 2011" is 2011-10-20.
 */
function dateOf(names: readonly string[]): Pick<ExamFile, "otherDate"> & { date?: string } {
  const dates = names.flatMap(datesIn);
  const days = dates.filter((date) => date.length === DAY_LENGTH);
  // What the names say apart from the six digits, the most exact first.
  const hints = names.flatMap((name) => datesIn(name.replaceAll(SIX_DIGITS, " "))).toSorted((a, b) => b.length - a.length);
  const hint = hints.find((date) => date.length < DAY_LENGTH);
  const sureDay = hints.find((date) => date.length === DAY_LENGTH);
  const confirmed = hint && days.find((date) => date.startsWith(hint));
  const date = confirmed ?? sureDay ?? days[0] ?? dates.toSorted((a, b) => b.length - a.length)[0];
  const sixDigits = names.map(sixDigitDaysIn).find(Boolean);
  // "01082026" beside "8012026" has the month first in one of them.
  const otherDate = date && (inYearOf(hint, date) ?? swappedIn(names, date));
  if (otherDate) return { date, otherDate };
  if (confirmed || sureDay || !sixDigits) return { date };
  const readings = [sixDigits.yearFirst, sixDigits.dayFirst];
  // "ht13" and "vt13" say which study year the exam is of. Its re-exams go on into the next year.
  const term = termYearIn(names.join(" "));
  const ofTerm = readings.filter(
    (reading) => reading.length === DAY_LENGTH && term && [0, 1].includes(Number(reading.slice(0, YEAR_LENGTH)) - Number(term)),
  );
  if (ofTerm.length === 1) return { date: ofTerm[0] };
  const otherReading = readings.find((reading) => reading !== date && days.includes(reading));
  return { date, ...(date && readings.includes(date) && otherReading && { otherDate: otherReading }) };
}

/** The day that has the month of `date` for its day and the other way around, when it is in one of `names` that lacks `date`. */
function swappedIn(names: readonly string[], date: string): string | undefined {
  const swapped = knownDate(date.slice(0, YEAR_LENGTH), date.slice(8), date.slice(5, 7));
  const isElsewhere = names.map(datesIn).some((dates) => dates.includes(swapped) && !dates.includes(date));
  return swapped.length === DAY_LENGTH && isElsewhere ? swapped : undefined;
}

type ReadDate = ReturnType<typeof dateOf>;

/**
 * `own` with what `beside` says of the date. "Tenta 2018 - November.pdf" can stand beside its day, and "tenta_201011.pdf"
 * beside its month.
 */
function withDateBeside(own: ReadDate, beside: string): ReadDate {
  if (LAST_YEARS.test(beside)) return own;
  const sure = onlyDateIn(beside.replaceAll(/(?<!\d)\d{6}(?!\d)/g, " "));
  const date = sure ?? onlyDateIn(beside);
  // Six digits beside a file, often of the exam beside its solutions, can mean two days just as its own can.
  if (!date || (!sure && date === own.date)) return own;
  if (date.startsWith(own.date ?? "")) return { date };
  // "051021" beside "211005" is the same day in both orders, so neither says which.
  if (!sure && date === own.otherDate) return own;
  if (date.length > YEAR_LENGTH && own.otherDate?.startsWith(date)) return { date: own.otherDate };
  const otherDate = inYearOf(own.date, date);
  if (otherDate) return { date, otherDate };
  // "tenta-13dec19.pdf" beside "2013-12-19", and "140101" beside "14 januari 2014", which can also be the day of a notice.
  if (sure?.length !== DAY_LENGTH || own.date?.length !== DAY_LENGTH) return own;
  if (sure === `20${own.date.slice(8)}-${own.date.slice(5, 7)}-${own.date.slice(2, 4)}`) return { date: sure };
  return own.otherDate && sure.startsWith(own.date.slice(0, MONTH_LENGTH)) ? { date: own.date, otherDate: sure } : own;
}

/** The date in `text`, unless it has several and so does not say which one counts. */
export function onlyDateIn(text: string): string | undefined {
  const years =
    text.match(/(?<!\d)(20\d\d|\d{6}|\d{8}|\d\d-\d\d-\d\d|\d\d\.\d\d\.\d\d)(?!\d)/g) ?? text.toLowerCase().match(MONTHS_WITH_YEAR) ?? [];
  return years.length === 1 ? datesIn(text.toLowerCase())[0] : undefined;
}

/** Whether `text` is about practice material or anything else that only sounds like an exam. */
export const isPractice = (text: string) => NOT_AN_EXAM.test(plainName(text));

/** Whether a file with this name can be a paper, and not a recording or a program. */
export const isDocument = (fileName: string) => !OTHER_EXTENSION.test(fileName.trim().toLowerCase().replace(EXTENSION, ""));

/** A course memo, the "kurs-PM", or notes of a lecture, such as "TMA982_F8_2025.pdf" and "Fö 52". */
const MEMO_OR_LECTURE = /(?<![a-zåäö])(pm(?![a-zåäö])|fö?[-_ ]*\d{1,2}(?!\d))/;

const isShortWithDate = (name: string) =>
  datesIn(name).length > 0 &&
  !MEMO_OR_LECTURE.test(name) &&
  name.replaceAll(ANY_MONTH, "").replaceAll(/[^a-zåäö]/g, "").length <= MAX_SHORT_NAME;

/** `fileName` in lower case, without what says nothing of the exam. */
const plainName = (fileName: string) =>
  fileName
    .normalize("NFC")
    .trim()
    .replaceAll(/(?<=[a-zåäö])(?=[A-ZÅÄÖ])/g, " ")
    .toLowerCase()
    .replace(EXTENSION, "")
    .replaceAll(COPY, "")
    // Some teachers glue a word for the exam or its solutions to what follows, as in "temve34020250818.pdf".
    .replace(/^(te|fa)(?=[a-z]{3}\d{3}(?:\d{6}|\d{8})?(?!\d)|(?:[a-z]{3})?20\d{6})/, (word) => (word === "te" ? "tes " : "facit "))
    .replaceAll(COURSE_CODE, " ")
    .replaceAll(YEARS, (years, from: string, to: string) => (Number(to) - Number(from) === 1 ? from : years))
    // "200112xx" is December 2001.
    .replaceAll(/(?<!\d)(20\d\d)(\d\d)xx/g, "$1-$2 ")
    .replaceAll("förmiddag", "fm")
    .replaceAll("eftermiddag", "em")
    .replaceAll("byggnadsakustik", " ba ")
    .replaceAll("byggnadsfysik", " bf ")
    .replaceAll(ASIDE, " ")
    .replaceAll(SOLUTIONS_AND_ANSWERS, "$1 ");

/**
 * What the names of a file say of an exam, such as its own name and the text of a link to it. Null when they have no
 * date, or name something other than an exam. A date in the text beside the names, as in "2023-04-26: exam, solutions", fills in
 * what they lack, but does not make a file an exam.
 */
export function readFileName(fileNames: readonly string[], beside = ""): ExamFile | null {
  const names = fileNames.map(plainName);
  const name = names.join(" ");
  // "june_solns_2022" has a word inside its date.
  const withoutWords = names.map((part) => part.replaceAll(SOLUTION, "").replaceAll(/[-_ ]+/g, " "));
  const read = dateOf(names);
  const own = read.date && read.date.length > YEAR_LENGTH ? read : dateOf(withoutWords);
  const { date = EXAM.test(name) ? termYearIn(name) : undefined, otherDate } = withDateBeside(own, beside);
  const isOther = fileNames.some((part) => HIDDEN.test(part)) || names.some((part) => OTHER_EXTENSION.test(part));
  if (TRIAL_EXAM.test(names[0] ?? "")) return null;
  // The exam of a study year is in that year or the next, so a later date beside the name is of another exam.
  const year = YEAR_BEFORE_EXAM.exec(names[0] ?? "")?.[1];
  if (year && date && Number(date.slice(2, YEAR_LENGTH)) > Number(year) + 1) return null;
  // A span of several years is a collection.
  if (!date || isOther || NOT_AN_EXAM.test(name) || name.search(YEARS) >= 0) return null;
  const hasSolution = name.search(SOLUTION) >= 0;
  // The archives keep a folder of exams per course, so a name of only a date is an exam.
  const isExam = EXAM.test(name) || names.some(isShortWithDate);
  if (!isExam && !hasSolution) return null;
  const words = name
    .replaceAll(SOLUTION, "")
    .replaceAll(EXAM_WORDS, "")
    .replaceAll(/(?<![a-zåäö])(to|for|of|with|and|till|för|av|med|och)(?![a-zåäö])/g, "")
    .replaceAll(/[^a-zåäö\d]/g, "");
  const variants = date.length === DAY_LENGTH ? VARIANTS : [...VARIANTS, NUMBERED];
  const [variant, ...others] = variants.flatMap((regex) => regex.exec(name)?.[1] ?? []).map(variantName);
  // A number and the term say more than the other words, which differ between an exam and its solutions.
  const label = variant ? `${[variant, ...others].join(" ")} ${/(?<![a-zåäö])[vh]t/.exec(name)?.[0] ?? ""}` : words;
  return {
    date,
    ...(otherDate && { otherDate }),
    label,
    ...(variant && { variant }),
    kind: QUIZ.test(name) ? "quiz" : "exam",
    hasPaper: !hasSolution || TOGETHER.test(name),
    hasSolution,
  };
}

/** A word for a mock can also follow one for its solutions, as in "svarovningstent1dec18". */
const NOT_IN_WORD = "(?<![a-zåäö](?<!svar|facit|till|lösn|losn|lösningar|losningar|solution|solutions))";
const PRACTICE =
  "(?:ex(?:em|e)pel(?:[-_ ]på)?|(?:ö|oe?|o_)vn(?:ings?)?|typ|prov|test|tr(?:ä|ae?)nings?|demo|mock|modell?|sample|practi[cs]e|example|trial|fiktiv[at]?|ex)";
const PRACTICE_AFTER = "(?:exempel|(?:ö|oe?)vn(?:ing)?|traning|mock|sample|practi[cs]e|example)";
const TEST_WORD = "(?:ten[ta]|ten(?![a-zåäö])|tnt|exam|dugg|quiz)[a-zåäö]*";
/** The words that say a file is a mock, such as "övningstenta", "exempel på sals-dugga" and "exam-example". */
const MOCK = new RegExp(
  [
    `${NOT_IN_WORD}${PRACTICE}[-_ .]*(?:(?:hem|sals|written|digital|final)[-_ ]*)?(?<word>${TEST_WORD})`,
    `(?<other>${TEST_WORD}?)[-_ .(]*${PRACTICE_AFTER}(?![a-zåäö]|[-_ ]*(?:quest|prob|sess|uppg))`,
  ].join("|"),
  "g",
);
/** Several mocks, or problems to practise on, which "tentamensuppgifter" are. */
const NOT_ONE_MOCK = /tentor|amina|duggor|exams(?!ol)|quizz|examin|examensarb|uppg|fråg|frag|problem|integral/;
/** Files that name a mock without being one, or with only a part of it. */
const NOT_A_MOCK =
  /samling|derivat|(?:tentamens|examens)[-_ ]*(?:uppg|fråg|problem)|demonstration|partiell|partial|formel|formula|instru[ck]tion|(?<![a-z])info/;
/** The digits of a number up to 19, since larger ones are years, and its letter. Two digits right after a word are a year too. */
const NUMBER = "0?(?<number>(?:(?<=[-_ .]|nr)1)?\\d(?:[a-d](?![a-zåäö]))?)";
/** What makes the number before it a day, as in "12 maj", "12:e maj" and "12 05 2023". */
const REST_OF_DATE = `[/.:o]\\d|-\\d\\d|(?::?[ae])?[-_ ]+(?:${MONTH_NAMES})(?![a-zåäö])|(?<=\\d\\d)[-_. ]\\d\\d[-_. ]20\\d\\d`;
/** The number of a mock, right after the words for it or after its year: "exempeltenta 1", "Övningsdugga 2A" and "demo_exam_HT26_1". */
const MOCK_NUMBER = new RegExp(
  `^[-_ ]*(?:(?:[hv]t?[-_ ]?\\d\\d|20\\d\\d)[-_ ]+)?(?:nr[-_. ]*)?(?:${NUMBER}(?!\\d|${REST_OF_DATE})|(?<=[-_ ])(?<letter>[a-d])(?![a-zåäö\\d])|(?<roman>iii?(?![a-zåäö])|i$))`,
);
/** "solutionv2" is the second version of the solutions. */
const SOLUTION_NUMBER = new RegExp(`(?:${SOLUTION.source})[-_ ]*(?<!v)${NUMBER}(?!\\d)`);
/** The number of a mock in words right before those for it, as in "En andra övningstentamen". */
const ORDINALS = [/(?:första|first)[-_ ]*$/, /(?:andra|second)[-_ ]*$/, /(?:tredje|third)[-_ ]*$/];

/** "Lösningar till exempelduggan finns här", which is a link to the solutions. */
const SOLUTIONS_TO = new RegExp(`(?:${SOLUTION.source}) (?:till|to|for|för|på)(?: the| en| a)? $`);
/** "Exempeltenta, med lösningar: här", unless another link comes before the solutions. */
const LINE_TOGETHER = /^(?:(?!här|here|tes(?![a-zåäö])|pdf|länk|link).)*(?<![a-z])(?:med|with|inkl)/;

const INCLUDED = /(?:solution|answer|lösning|facit)[a-zåäö]* (?:included|inklud)/;

interface NamedMock {
  kind: MockKind;
  /** What stands before and after the words for the mock. */
  start: string;
  rest: string;
  number?: string;
}

/** The number at the start of `text`, which follows the words for a test. */
function numberAt(text: string): string | undefined {
  const { number, letter, roman } = MOCK_NUMBER.exec(text)?.groups ?? {};
  return (number ?? letter)?.toUpperCase() ?? roman?.length.toString();
}

/** The last mock that `text` names. */
function mockIn(text: string): NamedMock | undefined {
  const match = [...text.matchAll(MOCK)].findLast(({ groups }) => !NOT_ONE_MOCK.test(groups?.word ?? groups?.other ?? ""));
  if (!match) return undefined;
  const rest = text.slice(match.index + match[0].length);
  const start = text.slice(0, match.index);
  const ordinal = ORDINALS.findIndex((word) => word.test(start)) + 1;
  return {
    kind: /dugg|quiz/.test(match[0]) ? "mock-quiz" : "mock-exam",
    start,
    rest,
    number: numberAt(rest) ?? (ordinal > 0 ? String(ordinal) : undefined),
  };
}

/** The number of a mock in `name`, which can leave to another name of the file to say that it is one, as in "tenta 1". */
function mockNumberIn(name: string): string | undefined {
  const test = new RegExp(TEST_WORD).exec(name);
  return (
    mockIn(name)?.number ??
    (test ? numberAt(name.slice(test.index + test[0].length)) : undefined) ??
    SOLUTION_NUMBER.exec(name)?.groups?.number?.toUpperCase()
  );
}

/**
 * What the names of a file say of a mock, or null when they name none. `line` is the text before a link whose own words say
 * nothing, as in "Övningstenta 1 och lösningar". Only for files that `readFileName` cannot read, since teachers also call an
 * old exam an example.
 */
export function readMockName(fileNames: readonly string[], line = ""): MockFile | null {
  const names = fileNames.map(plainName);
  const all = names.join(" | ");
  const isOther = fileNames.some((part) => HIDDEN.test(part)) || names.some((part) => OTHER_EXTENSION.test(part));
  if (isOther || NOT_A_MOCK.test(all) || readFileName(fileNames.slice(0, 1))?.kind === "exam") return null;
  // The last name is what the link says, which the teacher wrote for the students.
  const named = names.toReversed().flatMap((name) => mockIn(name) ?? []);
  const inLine = mockIn(plainName(line));
  // "Practice exam, and the old exam:" goes on to another exam.
  const before = inLine && !mentionsExams(inLine.rest) ? inLine : undefined;
  const mock = named[0] ?? before;
  if (!mock) return null;
  const { date: day, otherDate } = dateOf(names);
  // Digits that can mean two days say only the year.
  const ownDate = otherDate ? day?.slice(0, YEAR_LENGTH) : day;
  const date = ownDate ?? termYearIn(all) ?? (before && (onlyDateIn(line) ?? termYearIn(plainName(line)))) ?? null;
  const numbers = [...names.toReversed().map(mockNumberIn), before?.number];
  const variant = numbers.find(Boolean);
  const isSolution = all.search(SOLUTION) >= 0;
  const isTogether = isSolution ? TOGETHER.test(all) || INCLUDED.test(all) : before && LINE_TOGETHER.test(before.rest);
  const hasSolution = isSolution || (before !== undefined && (before.rest.search(SOLUTION) >= 0 || SOLUTIONS_TO.test(before.start)));
  // In "ovningstent1dec18" the digit is the number, and not the day.
  const isNumberAsDay = date !== null && Number(date.slice(MONTH_LENGTH + 1)) === Number(variant);
  return {
    date: isNumberAsDay ? date.slice(0, MONTH_LENGTH) : date,
    kind: mock.kind,
    ...(variant && { variant }),
    hasPaper: !hasSolution || Boolean(isTogether),
    hasSolution,
    ...(named.length === 0 && { isOnLine: true }),
    ...(fileNames.some((name) => WITHOUT_SOLUTION.test(name.toLowerCase())) && { isWithoutSolution: true }),
  };
}

/** Every course code in `text`, such as "BOM325" and "BOM370" in "BOM325_BOM370 Hydrogeologi". */
export const courseCodesIn = (text: string) => [
  ...new Set([...text.matchAll(COURSE_CODE)].map(([, letters, digits]) => `${letters!.toUpperCase()}${digits}`)),
];

export interface LinkedFile extends ExamFile {
  code: string;
  url: string;
}

export interface LinkedMock extends MockFile {
  code: string;
  url: string;
  /** The page or folder that links to it. Its solutions are there too. */
  page: string;
}

export type LinkedPaper = LinkedFile | LinkedMock;

/** The key of a mock with only the year of its date, which is all that some pages say. */
export const yearKeyOf = ({ code, date, kind, variant = "" }: Pick<SourcedPaper, "code" | "date" | "kind" | "variant">) =>
  `${code} ${date?.slice(0, YEAR_LENGTH)} ${kind} ${variant}`;

/** Whether two dates can be the same one, when one of them can lack its day or month. */
export const isSameDate = (a: string | null, b: string | null) =>
  a === b || (a !== null && b !== null && (a.startsWith(b) || b.startsWith(a)));

/** Mocks of a course with the same key are the same one. */
const mockKeyOf = ({ code, date, kind, variant = "" }: LinkedMock) => `${code} ${date} ${kind} ${variant}`;

/**
 * Whether `solution` can be of `paper` on the same page. Solutions often lack the number or the day, and the first mock
 * often gets its number only when there is a second one.
 */
const canBeOf = (solution: LinkedMock, paper: LinkedMock) => {
  const isNumber = solution.variant === paper.variant;
  return (
    solution.kind === paper.kind &&
    (isNumber || !solution.variant || (solution.variant === "1" && !paper.variant)) &&
    (solution.date === null || (paper.date === null && isNumber && solution.variant !== undefined) || isSameDate(solution.date, paper.date))
  );
};

/** `files` with the number and the day that any link to the same file says. */
function withAllSaid(files: readonly LinkedMock[]): LinkedMock[] {
  const links = Map.groupBy(files, ({ code, kind, url }) => `${code} ${kind} ${url}`);
  return files.map((file) => {
    const same = links.get(`${file.code} ${file.kind} ${file.url}`) ?? [];
    const variant = file.variant ?? same.find((other) => other.variant)?.variant;
    const [date = null] = same
      .flatMap((other) => (other.date?.startsWith(file.date ?? "") ? [other.date] : []))
      .toSorted((a, b) => b.length - a.length);
    return { ...file, date, ...(variant && { variant }) };
  });
}

/** The files of one page. When a paper has a copy without solutions, the only other copy has them. */
function withSolutionsSaid(files: readonly LinkedMock[]): LinkedMock[] {
  const without = files.filter((file) => file.hasPaper && file.isWithoutSolution);
  const links = new Set(without.map(({ url }) => url));
  const others = files.filter(({ hasPaper, url }) => hasPaper && !links.has(url));
  const copies = new Map(
    without.flatMap((file) => {
      const same = others.filter(
        ({ kind, variant, date }) => kind === file.kind && variant === file.variant && (file.date === null || isSameDate(file.date, date)),
      );
      return new Set(same.map(({ url }) => url)).size === 1 ? [[file, same[0]!] as const] : [];
    }),
  );
  const solved = new Set([...copies.values()].map(({ url }) => url));
  return files.map((file) => ({
    ...file,
    date: copies.get(file)?.date ?? file.date,
    hasSolution: file.hasSolution || solved.has(file.url),
  }));
}

type PageMock = Omit<SourcedPaper, "source"> & Pick<LinkedMock, "page">;

/** The mocks that one page has of a course. */
function mocksOfPage(linked: readonly LinkedMock[]): PageMock[] {
  const files = withSolutionsSaid(linked);
  const papers = new Map(files.filter(({ hasPaper }) => hasPaper).map((file) => [mockKeyOf(file), file]));
  const [exact = [], partly = []] = [true, false].map((isExact) =>
    files.filter((file) => (file.hasPaper || papers.has(mockKeyOf(file))) === isExact),
  );
  const placed = partly.map((file) => {
    const [paper, ...others] = [...papers.values()].filter((one) => canBeOf(file, one));
    return paper && others.length === 0 ? { ...file, date: paper.date, variant: paper.variant } : file;
  });
  return [...Map.groupBy([...exact, ...placed], mockKeyOf).values()].flatMap((same) => {
    const { code, date, kind, variant, page } = same[0]!;
    const urlsOf = (hasPaper: boolean, hasSolution: boolean) => [
      ...new Set(same.flatMap((file) => (file.hasPaper === hasPaper && file.hasSolution === hasSolution ? [file.url] : []))),
    ];
    const mock = { code, date, kind, ...(variant && { variant }), page };
    const [alone, together] = [urlsOf(true, false), urlsOf(true, true)];
    // A page can have a mock 1 for each of several quizzes. Only the line of the solutions then says whose they are.
    if (alone.length > 1 || together.length > 1) {
      const isAfter = (url: string) => (file: LinkedMock, i: number) =>
        !file.hasPaper && file.isOnLine && files.slice(0, i).findLast(({ hasPaper }) => hasPaper)?.url === url;
      return [
        ...alone.map((url) => ({ ...mock, paper: url, solution: files.find(isAfter(url))?.url ?? null })),
        ...together.map((url) => ({ ...mock, paper: url, solution: url })),
      ];
    }
    const [both = null] = together;
    return [{ ...mock, paper: alone[0] ?? both, solution: urlsOf(false, true)[0] ?? both }];
  });
}

const isComplete = ({ paper, solution }: PageMock) => paper !== null && solution !== null;

/** `mocks` with the month or day that another page says, when that page and the others have only one of the same year and number. */
function withExactDates(mocks: readonly PageMock[]): PageMock[] {
  const sameYear = Map.groupBy(mocks, yearKeyOf);
  return mocks.map((mock) => {
    const same = sameYear.get(yearKeyOf(mock)) ?? [];
    const [date, ...others] = new Set(same.flatMap((other) => (other.date !== mock.date && other.date ? [other.date] : [])));
    const isOnPage = same.some((other) => other.page === mock.page && other.date === date);
    return date && mock.date && others.length === 0 && !isOnPage && date.startsWith(mock.date) ? { ...mock, date } : mock;
  });
}

/**
 * The mocks of every page, once each: those of the first page with both a paper and its solutions, or else of the first
 * page. Teachers write new mocks under the same numbers, so a paper never goes with the solutions on another page.
 */
function pairMocks(files: readonly LinkedMock[]): Omit<SourcedPaper, "source">[] {
  const pages = Map.groupBy(withAllSaid(files), ({ code, page }) => `${code} ${page}`);
  const listed = withExactDates([...pages.values()].flatMap(mocksOfPage));
  const sameNumber = Map.groupBy(listed, ({ code, date, kind, variant }) => `${code} ${date} ${kind} ${variant}`);
  const mocks = [...sameNumber.values()].flatMap((same) => {
    const copies = [...Map.groupBy(same, ({ page }) => page).values()];
    return copies.find((page) => page.some(isComplete)) ?? copies[0] ?? [];
  });
  const sameYear = Map.groupBy(mocks, yearKeyOf);
  return mocks.map(({ page: _, ...mock }) => {
    const isOnly = sameYear.get(yearKeyOf(mock))?.length === 1;
    return isOnly ? { ...mock, date: mock.date?.slice(0, YEAR_LENGTH) ?? null } : mock;
  });
}

/** One paper per exam and per mock among `files`. */
export const pairFiles = (files: readonly LinkedPaper[]): Omit<SourcedPaper, "source">[] => [
  ...pairExams(files.flatMap((file) => (isMock(file) ? [] : [file]))),
  ...pairMocks(files.filter(isMock)),
];

/**
 * One paper per exam, with its solutions when they are in a file of their own. A file with both is used for what no
 * other file has, and solutions without their exam are kept, since they often repeat the problems.
 */
const pairExams = (files: readonly LinkedFile[]): Omit<SourcedPaper, "source">[] =>
  [...Map.groupBy(files, ({ code, date, kind, sitting }) => `${code} ${date} ${kind} ${sitting?.isStudyYear}`).values()].flatMap(
    (sameDate) => {
      const isYear = sameDate[0]!.date.length === YEAR_LENGTH;
      // Archives number exams in different ways, so the variant only counts when there are several to tell apart.
      // Solutions in several parts can belong to one exam, so the papers decide when there are any.
      const papers = sameDate.filter(({ hasPaper }) => hasPaper);
      const hasVariants = new Set((papers.length > 0 ? papers : sameDate).flatMap(({ variant }) => variant ?? [])).size > 1;
      // Solutions without a variant are of every exam that has none of its own.
      const shared = hasVariants && !isYear && papers.length > 0 ? sameDate.filter(({ variant, hasPaper }) => !variant && !hasPaper) : [];
      const own = sameDate.filter((file) => !shared.includes(file));
      const exams = [...Map.groupBy(own, ({ label, variant }) => (isYear ? label : hasVariants && variant)).values()];
      return exams.map((same) => {
        const { code, date, otherDate, kind, variant, sitting } = same[0]!;
        const urlOf = (hasPaper: boolean, hasSolution: boolean) =>
          same.find((file) => file.hasPaper === hasPaper && file.hasSolution === hasSolution)?.url;
        const both = urlOf(true, true);
        const paper = urlOf(true, false) ?? both ?? null;
        // A page can link to the exam by mistake where its solutions should be, when another page has them.
        const solution = same.find((file) => !file.hasPaper && file.hasSolution && file.url !== paper)?.url;
        return {
          code,
          date,
          ...(otherDate && { otherDate }),
          kind,
          ...((hasVariants || sitting) && variant && { variant }),
          ...(sitting && { sitting }),
          paper,
          solution: solution ?? urlOf(false, true) ?? both ?? shared[0]?.url ?? null,
        };
      });
    },
  );
