/** Parses exam dates, kinds, variants, and solution flags from student/teacher archive filenames. */
import { z } from "zod";
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

export interface ExamFile {
  date: string;
  /** Second reading of ambiguous six-digit dates such as "180820". */
  otherDate?: string;
  kind: SourcedPaper["kind"];
  hasPaper: boolean;
  hasSolution: boolean;
  sitting?: SourcedPaper["sitting"];
  label?: string;
  variant?: string;
}

export interface LinkedFile extends ExamFile {
  code: string;
  url: string;
}

export const YEAR_LENGTH = 4;
const MONTH_LENGTH = 7;
const DAY_LENGTH = 10;

const pad2 = (s: string) => (s.length === 1 && /\d/.test(s) ? `0${s}` : s);

/** Returns the valid prefix of a date: "2025-02-30" -> "2025-02", "2025-13-01" -> "2025". */
export function knownDate(year: string, month = "", day = ""): string {
  const m = pad2(month);
  if (!/^(0[1-9]|1[0-2])$/.test(m)) return year;
  const date = `${year}-${m}-${pad2(day)}`;
  return z.iso.date().safeParse(date).success ? date : `${year}-${m}`;
}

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
const MONTH_RES = MONTHS.map((m) => new RegExp(`^${m}`));
const AFTER_WORD = "(?<![a-zåäö](?<!tent|tenta|tentamen|exam|svar|lösning|lösningar|solution|solutions))";
const MN_RAW = MONTHS.join("|");
const NAMED_MONTH = `${AFTER_WORD}(?<mn>${MN_RAW})(?![a-zåäö])`;
const DAY_BEFORE_NAME = "(?<!\\d)(?<d>(?<![a-zåäö])\\d\\d?|\\d\\d?(?=[a-z]))";
const SWEDISH_MONTH = "(?<![a-zåäö])(?<mn>januari|februari|mars|maj|juni|juli|augusti|oktober)";
const ANY_MONTH = new RegExp(`${AFTER_WORD}(?:${MN_RAW})(?![a-zåäö])`, "g");
const M = "(?<m>0[1-9]|1[0-2])";
const D = "(?<d>0[1-9]|[12]\\d|3[01])";
const Y = "(?<y>20\\d\\d)";
const pat = (text: string) => new RegExp(`(?<!\\d)${text}(?!\\d)`);
const MONTHS_WITH_YEAR = new RegExp(`(?<![a-zåäö])(?:${MN_RAW}) ?\\d\\d(?![\\d.:]|-\\d\\d)`, "g");
const monthNumber = (name: string) => pad2(String(MONTH_RES.findIndex((r) => r.test(name)) + 1));

/** Date patterns ordered least-ambiguous first among equally specific formats; all use named groups `y`, `m`/`mn`, `d`. */
const DATES: readonly RegExp[] = [
  pat(`${Y}[-_. ]?${M}[-_. ]?${D}`),
  pat(`${Y}\\.${D}\\.${M}`),
  pat(`${Y}[-_](?<m>0?[1-9]|1[0-2])[-_](?<d>\\d\\d?)`),
  pat(`(?<d>\\d\\d?)/(?<m>\\d\\d?)[-/ ]${Y}`),
  pat(`${D}[-_. ]?${M}[-_. ]?${Y}`),
  pat(`(?<d>[1-9])${M}${Y}`),
  pat(`${M}[-_]${D}[-_]${Y}`),
  pat(`${NAMED_MONTH}[-_ ]?(?<d>\\d\\d?)(?:st|nd|rd|th)?[-_, ]{1,3}${Y}`),
  new RegExp(`${DAY_BEFORE_NAME}[-_ ]?(?<mn>${MN_RAW}),?[-_ ]?${Y}(?!\\d)`),
  new RegExp(`(?<!\\d)${Y}[-_ ]?(?<mn>${MN_RAW})(?![a-zåäö])[-_ ]?(?<d>\\d\\d?)?(?!\\d)`),
  pat(`${Y}[-_ ]${M}`),
  pat(`${D}\\.${M}\\.(?<y>\\d\\d)`), // Dots mean day-first.
  pat(`(?<y>\\d\\d)(?<s>[-_. ]?)${M}\\k<s>${D}`),
  pat(`${D}(?<s>[-_. ]?)${M}\\k<s>(?<y>\\d\\d)`),
  pat(`${Y}${M}`),
  pat(`${NAMED_MONTH}[-_ ]?${Y}`),
  pat(`${NAMED_MONTH}(?<y>\\d\\d)`),
  new RegExp(`${DAY_BEFORE_NAME}[-_ ]?(?<mn>${MN_RAW})[-_ ]?(?<y>\\d\\d)(?![\\d.:]|-\\d\\d)`),
  pat(`${SWEDISH_MONTH} (?<y>\\d\\d)(?![.:])`),
  new RegExp(
    `(?!.*(?<!\\d)20\\d\\d(?!\\d))(?=.*(?:tent|svar|l(?:ö|oe?)s|facit|(?<![a-z])tes(?![a-z])))^.*${NAMED_MONTH}[-_ ](?<y>1[5-9]|2\\d)(?![\\d.:/])`,
  ),
  /(?:tenta(?:men)?|exam|lös[a-zåäö]*|solutions?|facit)[-_ ]?(?<y>2[1-9])(?<m>0[1-9]|1[0-2])(?!\d)/,
  pat(Y),
];

const readGroups = ({ y = "", m, mn, d }: Record<string, string | undefined>) =>
  knownDate(y.length === 2 ? `20${y}` : y, mn ? monthNumber(mn) : m, d);

const EXTENSION = /(\.(pdf|docx?|png|html?))+$/;
const OTHER_EXTENSION = /\.[a-z][a-z0-9]{0,4}$/;
const COPY = /\s*(\(\d+\)|- kopia)$|^(copy|kopia) (of|av) /g;
const HIDDEN = /^\._/;
const COURSE_CODE = new RegExp(`${AFTER_WORD}([a-z]{3})[ -]?(\\d{3})(?=(?:20\\d\\d|\\d{6}|\\d{8})?(?!\\d))`, "gi");
const YEARS = /(20\d\d)[-–](20\d\d)(?!\d)/g;
const NOT_AN_EXAM =
  /exemp(?!el på l)|prov(tenta|dugga)|typ(tent|dugg)|(?<![a-z])((prov|test)[-_ ]*|ex[-_ ]+)(tent|tnt|dugg|exam)|(?<![a-z])ex(tnt|dugg)|(tentamens|exam)beskrivning|(exam|tenta(men)?)[-_ ]*types|pm[-_ ]*tenta|adressavkodning|assemblerprogrammering|begrepp|bevis[-_ ]?sats|sant[-_ ]*falskt|schema|(?<!ans[-_ ])sammanfattning|repetit|^svar(are| till)[-_ ]*uppg|slides|pictures|mock(?![a-z])|exercise|example|datx\d|problem\d+re-?exam|tentaplugg|(?<![a-z])(kap(itel)?[-_ ]*\d|vecka|homework)|(exam|tenta(mens?)?)[-_ ]*regler|till[-_ ]*extra|l[äa]sanvisn|övn|ovn|demo(?!gra|kra)|fiktiv|model(?!ing|ling|ler|[-_ ]*sol)|tr[äa]ning|practice|formel|formula|blankett|(?<![a-z])cover|kriteri|(exam|tenta(men)?)[-_ ]*info|instruktion|teorilista|summary|uppg\d|rekommend|sortering|underlag|assignment|proje[ck]t(?![-_ ]?(led|manag|ekonom|plan|styr|org))|labb?(?![a-z])|workshop|examens(?![-_ ]*(thes|with))|instudering|fig(?![a-z])|figur|topics|sample|samling|presentation|protokoll|resultat|results|(tenta(mens?)?|exam)[-_ ]*statisti|statisti(k|cs)[-_ ]*(för|for|från|of|over)|granskning|genomgång|anteckn|kandidat|expectation|(?<!be)räkning|(?<!re-?)examinat|student|(?<![a-z])ss?\d\d(?!\d)|fel facit|(?<![a-z])(personal|rep)(?![a-z])/;
const TRIAL_EXAM = /(?<![a-z])trial[-_ ]*exam/;
const YEAR_BEFORE_EXAM = /^(1\d|2\d)[-_ ](?:re-?)?(?:exam|tenta)/;
const LAST_YEARS = /last year|förra året/i;
const ASIDE =
  /(without|utan|inga|ingen|ej|no)[-_ ]*(lös|los|l_s|svar|facit|sol|ans)[a-zåäö]*|(med|with|and|och|inkl)[-_ ]*form(el|ul)[-_ ]?[a-zåäö]*/g;
const SOLUTION =
  /(l(ö|oe|o|_|o_)?sn(ing)?|solution|(?<![a-z])soln?s?(?![a-z])|(?<![a-z])l(ö|oe?)s(?![a-zåäö])|(?<![a-z])lsgt?(?![a-z])|(?<!un)solved|rättningsmall|svar|facit|(?<![a-z])ans(?=wer|[^a-z]|$))[a-zåäö]*/g;
const EXAM =
  /tenta|(?<![a-z])tnta?|(?<![a-z])tes(en)?(?![a-z])|these|exam|problem|uppgifter|frågor|(?<![a-z])test(?![a-z])|dugg(a|or)|quiz|(?<![a-z])(ex|inspera)[-_ ]final/;
const EXAM_WORDS = new RegExp(`(${EXAM.source})(men)?`, "g");
const QUIZ = /dugg(a|or)|quiz/;
const SOLUTIONS_AND_ANSWERS =
  /((?:lös|solution|svar|answer|facit)[a-zåäö]*)[-_ ]*(?:och|and|&|\+)[-_ ]*(?=lös|solution|svar|answer|facit)/g;
const TOGETHER =
  /[+&]|(?<![a-z])(med|with|w|inkl|inklusive|incl|including|and|och)[-_. ]*((short|full|kortfattade|fullständiga|exempel på)[-_ ])?(lös|los|l_s|svar|facit|sol|ans)|tes[_ ]facit|i tesen/;
const VARIANTS = [
  /(?<![a-zåäö])(fm|em)(?![a-zåäö])/,
  /(?<![a-zåäö])(ba|bf)(?![a-zåäö])/,
  /(?<![a-zåäö])(kemi|fysik|teori|theory|problem)(?:s|del)?(?![a-zåäö])/,
  /(?:del|part|version|variant)[-_ ]*([1-9a-d])(?![a-zåäö\d])/,
  /(?:tenta(?:men)?|exam|tes|dugga|quiz)[-_ ]*([a-d])(?![a-zåäö\d])/,
  /\d{6}[-_ ]?([a-d])(?![a-zåäö\d])/,
];
const NUMBERED = /(?:tenta(?:men)?|exam|tes|dugga|quiz)[-_ ]*([1-9])(?![-_./ ]*\d{1,2}(?!\d))(?![a-zåäö\d])/;
const variantName = (text: string) => (text.length <= 2 ? text.toUpperCase() : `${text[0]!.toUpperCase()}${text.slice(1)}`);
const NOTES = /anteckning|föreläsning|övning|sammanfattning|lecture|exercise|labb/i;
const SIX_DIGITS = /(?<!\d)(\d\d)(\d\d)(\d\d)(?!\d)/g;
const MEMO_OR_LECTURE = /(?<![a-zåäö])(pm(?![a-zåäö])|fö?[-_ ]*\d{1,2}(?!\d))/;
const SYNONYMS: Record<string, string> = { förmiddag: "fm", eftermiddag: "em", byggnadsakustik: " ba ", byggnadsfysik: " bf " };
const SYNONYM_RE = /förmiddag|eftermiddag|byggnadsakustik|byggnadsfysik/g;

export const mentionsExams = (text: string) => /tent(a|or)|(?<![a-z])tes(en)?(?![a-z])|exam(?!ens|in|pl)|re-?exam|dugg/i.test(text);
export const isPractice = (text: string) => NOT_AN_EXAM.test(plainName(text));
export const isDocument = (fileName: string) => !OTHER_EXTENSION.test(fileName.trim().toLowerCase().replace(EXTENSION, ""));
export const courseCodesIn = (text: string) => [
  ...new Set([...text.matchAll(COURSE_CODE)].map(([, letters, digits]) => `${letters!.toUpperCase()}${digits}`)),
];

function datesIn(text: string): string[] {
  const today = new Date().toISOString();
  return DATES.flatMap((regex) => {
    const groups = regex.exec(text)?.groups;
    const date = groups && readGroups(groups);
    return date && date <= today ? [date] : [];
  }).toSorted((a, b) => b.length - a.length);
}

function sixDigitDaysIn(text: string) {
  return [...text.matchAll(SIX_DIGITS)]
    .map(([, first = "", month, last = ""]) => ({
      yearFirst: knownDate(`20${first}`, month, last),
      dayFirst: knownDate(`20${last}`, month, first),
    }))
    .find(({ yearFirst, dayFirst }) => yearFirst.length === DAY_LENGTH || dayFirst.length === DAY_LENGTH);
}

/** Infers whether six-digit dates in a folder are year-first or day-first when >=75% of unambiguous files agree. */
export function digitOrderOf(folder: readonly { name: string; file: Pick<ExamFile, "date" | "otherDate"> | null }[], latest = "") {
  const orders = folder.flatMap(({ name, file }) => {
    const days = sixDigitDaysIn(name);
    if (!file || !days || days.yearFirst === days.dayFirst) return [];
    const possible = file.otherDate ? [file.date, file.otherDate].filter((day) => day <= latest) : [file.date];
    if (possible.length !== 1) return [];
    return possible[0] === days.yearFirst ? ["year" as const] : possible[0] === days.dayFirst ? ["day" as const] : [];
  });
  const [order] = (["year", "day"] as const).filter((o) => orders.filter((x) => x === o).length >= orders.length * 0.75);
  return orders.length > 0 ? (order ?? null) : null;
}

export function examFilesIn(files: readonly { name: string; url: string }[], path: readonly string[]): LinkedFile[] {
  const kindOfFolder = path.findLast((f) => NOTES.test(f) || mentionsExams(f)) ?? "";
  const folderCodes = path.map(courseCodesIn).findLast((codes) => codes.length > 0) ?? [];
  const read = files.map(({ name, url }) => ({ name, url, file: readFileName([name]) }));
  const hasYearFirst = digitOrderOf(read) === "year";
  return read.flatMap(({ name, url, file }) =>
    !file || (NOTES.test(kindOfFolder) && !mentionsExams(name))
      ? []
      : [...new Set([...folderCodes, ...courseCodesIn(name)])].map((code) => ({
          ...file,
          ...(hasYearFirst && { otherDate: undefined }),
          code,
          url,
        })),
  );
}

function inYearOf(month: string | undefined, day: string): string | undefined {
  if (month?.length !== MONTH_LENGTH || day.length !== DAY_LENGTH || day.startsWith(month)) return undefined;
  const moved = knownDate(month.slice(0, YEAR_LENGTH), day.slice(5, 7), day.slice(8));
  return month.slice(2, YEAR_LENGTH) !== day.slice(8) && moved.length === DAY_LENGTH && moved.startsWith(month) ? moved : undefined;
}

const termYearIn = (text: string) => {
  const term = /(?<![a-z])(?:[hv]t[- _]?|[hv](?=2))(\d\d)(?!\d)/.exec(text)?.[1];
  return term && `20${term}`;
};

function dateOf(names: readonly string[]): Pick<ExamFile, "otherDate"> & { date?: string } {
  const dates = names.flatMap(datesIn).toSorted((a, b) => b.length - a.length);
  const days = dates.filter((d) => d.length === DAY_LENGTH);
  const hints = names.flatMap((n) => datesIn(n.replaceAll(SIX_DIGITS, " "))).toSorted((a, b) => b.length - a.length);
  const hint = hints.find((d) => d.length < DAY_LENGTH);
  const sureDay = hints.find((d) => d.length === DAY_LENGTH);
  const confirmed = hint && days.find((d) => d.startsWith(hint));
  const date = confirmed ?? sureDay ?? days[0] ?? dates[0];
  const swapped = date && knownDate(date.slice(0, YEAR_LENGTH), date.slice(8), date.slice(5, 7));
  const otherDate =
    date &&
    (inYearOf(hint, date) ??
      (swapped && swapped.length === DAY_LENGTH && names.map(datesIn).some((ds) => ds.includes(swapped) && !ds.includes(date))
        ? swapped
        : undefined));
  if (otherDate) return { date, otherDate };
  const sixDigits = names.map(sixDigitDaysIn).find(Boolean);
  if (confirmed || sureDay || !sixDigits) return { date };
  const readings = [sixDigits.yearFirst, sixDigits.dayFirst];
  const term = termYearIn(names.join(" "));
  const ofTerm = readings.filter((r) => r.length === DAY_LENGTH && term && [0, 1].includes(Number(r.slice(0, YEAR_LENGTH)) - Number(term)));
  if (ofTerm.length === 1) return { date: ofTerm[0] };
  const otherReading = readings.find((r) => r !== date && days.includes(r));
  return { date, ...(date && readings.includes(date) && otherReading && { otherDate: otherReading }) };
}

function onlyDateIn(text: string): string | undefined {
  const years =
    text.match(/(?<!\d)(20\d\d|\d{6}|\d{8}|\d\d-\d\d-\d\d|\d\d\.\d\d\.\d\d)(?!\d)/g) ?? text.toLowerCase().match(MONTHS_WITH_YEAR) ?? [];
  return years.length === 1 ? datesIn(text.toLowerCase())[0] : undefined;
}

function withDateBeside(own: ReturnType<typeof dateOf>, beside: string): ReturnType<typeof dateOf> {
  if (LAST_YEARS.test(beside)) return own;
  const sure = onlyDateIn(beside.replaceAll(SIX_DIGITS, " "));
  const date = sure ?? onlyDateIn(beside);
  if (!date || (!sure && (date === own.date || date === own.otherDate))) return own;
  if (date.startsWith(own.date ?? "")) return { date };
  if (date.length > YEAR_LENGTH && own.otherDate?.startsWith(date)) return { date: own.otherDate };
  const otherDate = inYearOf(own.date, date);
  if (otherDate) return { date, otherDate };
  if (sure?.length !== DAY_LENGTH || own.date?.length !== DAY_LENGTH) return own;
  if (sure === `20${own.date.slice(8)}-${own.date.slice(5, 7)}-${own.date.slice(2, 4)}`) return { date: sure };
  return own.otherDate && sure.startsWith(own.date.slice(0, MONTH_LENGTH)) ? { date: own.date, otherDate: sure } : own;
}

const isShortWithDate = (name: string) =>
  datesIn(name).length > 0 && !MEMO_OR_LECTURE.test(name) && name.replaceAll(ANY_MONTH, "").replaceAll(/[^a-zåäö]/g, "").length <= 4;

const plainName = (fileName: string) =>
  fileName
    .normalize("NFC")
    .trim()
    .replaceAll(/(?<=[a-zåäö])(?=[A-ZÅÄÖ])/g, " ")
    .toLowerCase()
    .replace(EXTENSION, "")
    .replaceAll(COPY, "")
    .replace(/^(te|fa)(?=[a-z]{3}\d{3}(?:\d{6}|\d{8})?(?!\d)|(?:[a-z]{3})?20\d{6})/, (w) => (w === "te" ? "tes " : "facit "))
    .replaceAll(COURSE_CODE, " ")
    .replaceAll(YEARS, (years, from: string, to: string) => (Number(to) - Number(from) === 1 ? from : years))
    .replaceAll(/(?<!\d)(20\d\d)(\d\d)xx/g, "$1-$2 ")
    .replaceAll(SYNONYM_RE, (w) => SYNONYMS[w]!)
    .replaceAll(ASIDE, " ")
    .replaceAll(SOLUTIONS_AND_ANSWERS, "$1 ");

export function readFileName(fileNames: readonly string[], beside = ""): ExamFile | null {
  const names = fileNames.map(plainName);
  const name = names.join(" ");
  const withoutWords = names.map((part) => part.replaceAll(SOLUTION, "").replaceAll(/[-_ ]+/g, " "));
  const read = dateOf(names);
  const own = read.date && read.date.length > YEAR_LENGTH ? read : dateOf(withoutWords);
  const { date = EXAM.test(name) ? termYearIn(name) : undefined, otherDate } = withDateBeside(own, beside);
  const isOther = fileNames.some((p) => HIDDEN.test(p)) || names.some((p) => OTHER_EXTENSION.test(p));
  const year = YEAR_BEFORE_EXAM.exec(names[0] ?? "")?.[1];
  if (TRIAL_EXAM.test(names[0] ?? "") || (year && date && Number(date.slice(2, YEAR_LENGTH)) > Number(year) + 1)) return null;
  if (!date || isOther || NOT_AN_EXAM.test(name) || name.search(YEARS) >= 0) return null;
  const hasSolution = name.search(SOLUTION) >= 0;
  if (!EXAM.test(name) && !names.some(isShortWithDate) && !hasSolution) return null;
  const words = name
    .replaceAll(SOLUTION, "")
    .replaceAll(EXAM_WORDS, "")
    .replaceAll(/(?<![a-zåäö])(to|for|of|with|and|till|för|av|med|och)(?![a-zåäö])/g, "")
    .replaceAll(/[^a-zåäö\d]/g, "");
  const [variant, ...others] = (date.length === DAY_LENGTH ? VARIANTS : [...VARIANTS, NUMBERED])
    .flatMap((r) => r.exec(name)?.[1] ?? [])
    .map(variantName);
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

/** Pairs exam files and solution files for each exam, sharing unlabelled solutions across variants when needed. */
export const pairFiles = (files: readonly LinkedFile[]): Omit<SourcedPaper, "source">[] =>
  [...Map.groupBy(files, ({ code, date, kind, sitting }) => `${code} ${date} ${kind} ${sitting?.isStudyYear}`).values()].flatMap(
    (sameDate) => {
      const isYear = sameDate[0]!.date.length === YEAR_LENGTH;
      const papers = sameDate.filter(({ hasPaper }) => hasPaper);
      const hasVariants = new Set((papers.length > 0 ? papers : sameDate).flatMap(({ variant }) => variant ?? [])).size > 1;
      const shared = hasVariants && !isYear && papers.length > 0 ? sameDate.filter(({ variant, hasPaper }) => !variant && !hasPaper) : [];
      const own = sameDate.filter((f) => !shared.includes(f));
      return [...Map.groupBy(own, ({ label, variant }) => (isYear ? label : hasVariants && variant)).values()].map((same) => {
        const { code, date, otherDate, kind, variant, sitting } = same[0]!;
        const urlOf = (hasPaper: boolean, hasSolution: boolean) =>
          same.find((f) => f.hasPaper === hasPaper && f.hasSolution === hasSolution)?.url;
        const both = urlOf(true, true);
        const paper = urlOf(true, false) ?? both ?? null;
        const solution = same.find((f) => !f.hasPaper && f.hasSolution && f.url !== paper)?.url;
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
