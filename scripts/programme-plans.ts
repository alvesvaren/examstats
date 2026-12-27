/**
 * Fetches every Chalmers programme plan of each academic year from 2021/2022 to the current one from the JSON API behind
 * chalmers.se and writes `data/programme-plans.json`: per academic year, programme and year of study, the courses with
 * their study periods and rules. Students follow the plan of the year they take a year of study in, so the planner
 * builds each start year's degree from them. The plans name no examiners or seats, so it also fetches the syllabus of
 * each course of the current year for the examiners and seats of its rounds. The degree requirements of a programme, and the
 * prerequisites of a master's programme, come from its programme syllabus of each year.
 * It also writes `data/names.json`, the English and Swedish names of every course and programme since 2021/2022, and the
 * newest academic year chalmers.se offers each course in, and `data/examiners.json`, who examined each course round and
 * when its exams were. It reads the rounds of the current year again each time, and those of the year before until its
 * last re-exams, and keeps the rest from the file.
 * A weekly GitHub Action runs it and commits the files when they change. The only code that knows that API.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import {
  academicYearOf,
  comparePeriods,
  roundOf,
  startYearOf,
  STUDY_PERIODS,
  tenths,
  type CourseRound,
  type PlanChoice,
  type PlanCourse,
  type PlanRequirement,
  type ProgrammePlan,
  type ProgrammePlansFile,
  type StudyPeriod,
  type Theme,
} from "../src/domain/programme-plans.ts";
import { examinersFileSchema, type ExaminedCourseYear, type ExaminedRound } from "../src/domain/examiners.ts";
import { normalize, type NamesFile } from "../src/domain/names.ts";
import { HEADERS, retry, TIMEOUT_MS } from "./http.ts";
import { readOptionalJson, writeJsonLines } from "./io.ts";
import { mapConcurrent, readMost } from "./map-concurrent.ts";
import { paragraphsOf } from "./plain-text.ts";

/** Plans for the next academic year replace the current ones in July, ahead of course registration. */
const ACADEMIC_YEAR_START_MONTH = 7;
/** The first academic year the API has plans for. */
const FIRST_START_YEAR = 2021;

function currentAcademicYear(today: Date) {
  const year = today.getFullYear() - (today.getMonth() + 1 < ACADEMIC_YEAR_START_MONTH ? 1 : 0);
  return `${year}/${year + 1}`;
}

const parseEnv = () =>
  z
    .object({
      API_URL: z.url().default("https://www.chalmers.se/api"),
      OUT_FILE: z.string().default("data/programme-plans.json"),
      NAMES_FILE: z.string().default("data/names.json"),
      EXAMINERS_FILE: z.string().default("data/examiners.json"),
      ACADEMIC_YEAR: z
        .string()
        .regex(/^\d{4}\/\d{4}$/)
        .default(currentAcademicYear(new Date())),
      CONCURRENCY: z.coerce.number().int().positive().default(4),
    })
    .parse(process.env);
type Env = ReturnType<typeof parseEnv>;

/** The API answers 403 to everything for a while after about 100 requests in a few seconds, so requests start this far apart. */
const REQUEST_INTERVAL_MS = 200;
const RETRIES = 6;
/** Retries back off long enough to outlast a spell of 403: 5 s, 10 s, 20 s, 40 s and 80 s. */
const RETRY_DELAY_MS = 5_000;
/** Enough of an error response to tell an API error from a firewall page in the log. */
const ERROR_BODY_LENGTH = 200;
/** Larger than the number of programmes in a year, so one page lists them all. */
const LIST_SIZE = 1000;
/** Fewer programmes than this means the API answered with something other than the full list. */
const MIN_PROGRAMMES = 40;
/** Fewer course names than this means the API answered with something other than every course since 2021/2022. */
const MIN_COURSE_NAMES = 1500;
/** Nearly every listed course has a round. With fewer than this share of a year's, the API left the rounds out. */
const MIN_COURSES_WITH_ROUNDS = 0.8;
/** With more than this share of a year's exam days unreadable, the API writes them in a new way. */
const MAX_UNREADABLE_DAYS = 0.02;
/** The last re-exams of an academic year are in August, after the next one has become the current year in July. */
const isPreviousYearOpen = (today: Date) => today.getMonth() + 1 >= ACADEMIC_YEAR_START_MONTH && today.getMonth() + 1 <= 9;

const PERIOD_CODES: Record<string, StudyPeriod> = { LP1: "LP1", LP2: "LP2", LP3: "LP3", LP4: "LP4", LP5: "Summer" };
const periodOf = (code: string | null) => PERIOD_CODES[code ?? ""] ?? "Other";
/** The plans name more themes, such as the design projects of architecture. Only these two are degree requirements the plans can answer. */
const THEME_NAMES: Record<string, Theme> = { MTS: "mts", Environment: "environment" };
const THEME_REQUIREMENTS: Record<string, Theme> = { CRED_MTS: "mts", CRED_MJO: "environment" };
/** A programme that admits no new students has no syllabus for this year. Its students follow the newest one before it. */
const SYLLABUS_YEARS_BACK = 5;
const CHOICE_KINDS: Record<string, PlanChoice["kind"]> = { MAN: "pick", OVER: "exclusive", REC: "recommended" };

const listSchema = z.object({
  results: z.array(z.object({ programCode: z.string(), name: z.string(), acYear: z.string() })),
});

/** A list row in English names the course or programme in English, and `nameAlt` in Swedish. */
const nameRowSchema = z.object({ name: z.string(), nameAlt: z.string().nullable(), acYear: z.string() });
/** One row per course and academic year it has a syllabus for. */
const courseNameRowSchema = nameRowSchema.extend({
  courseCode: z.string(),
  /** That year's syllabus marks the course as discontinued. */
  discont: z.enum(["0", "1"]).transform((flag) => flag === "1"),
});
const programmeNameRowSchema = nameRowSchema.extend({ programCode: z.string() });
const pageSchema = <T>(row: z.ZodType<T>) => z.object({ info: z.object({ count: z.number().int() }), results: z.array(row) });
export const courseListSchema = pageSchema(courseNameRowSchema);

const momentSchema = z.object({
  courseCode: z.string(),
  courseName: z.string(),
  cancelled: z.boolean(),
  moduleCode: z.string(),
  momentCredit: z.number().nullable(),
  rule: z.string(),
  ruleName: z.string(),
  studyPerodId: z.string().nullable(),
  blockSchedule: z.string().nullable(),
  momentSpecialisation: z.object({ concName: z.string().nullable() }).nullable(),
  momentThemes: z.array(z.object({ theme: z.string(), themeCredit: z.number().nullable() })),
  /** The plan entry. A course given twice a year has one entry per round. */
  ppId: z.number(),
  momentGroupings: z.array(
    z.object({
      varId: z.number(),
      cl: z.string(),
      benamning: z.string(),
      req_Courses: z.number().nullable(),
      req_Cred: z.number().nullable(),
    }),
  ),
});
type Moment = z.infer<typeof momentSchema>;

export const programmeSchema = z.object({
  search: z.object({
    results: z.array(
      z.object({
        programCode: z.string(),
        /** A programme without a plan can list one year class whose fields are all null. */
        yearClasses: z
          .array(z.looseObject({ grade: z.number().nullable() }))
          .transform((classes) => classes.filter((c) => c.grade !== null))
          .pipe(z.array(z.object({ grade: z.number().int().positive(), courseMoments: z.array(momentSchema) }))),
      }),
    ),
  }),
});

export const syllabusSchema = z.object({
  search: z.object({
    results: z.array(
      z.object({
        degreeWithDegreeRequirements: z.array(z.object({ reqCode: z.string(), reqCredit: z.number().nullable() })).nullable(),
        /** Lists of courses of which the degree needs one. Rows with the same id are one list. */
        degreeWithDegreeSpecRequirements: z.array(z.object({ degreeSpecId: z.number(), courseCode: z.string() })).nullable(),
        /** Master's programmes whose degree the programme's students can finish with. */
        accreditations: z.object({ forMastersProgramme: z.array(z.object({ masterCode: z.string() })) }).nullable(),
        /** A master's programme's specific prerequisites in courses and subjects, as text that may hold HTML. */
        prerequisites: z.string().nullable(),
      }),
    ),
  }),
});
type Syllabus = z.infer<typeof syllabusSchema>["search"]["results"][number];

/** The code of a change of a round's examiner. */
const EXAMINER_CHANGE = "EXAMINATOR";
/**
 * A change writes all examiners of the round in one text, such as "Ada Lovelace (ada), Grace Hopper (grace)". Their
 * Chalmers ids stay out of what the script keeps.
 */
const changedNames = z
  .string()
  .nullable()
  .transform((names) =>
    (names ?? "")
      .replace(/\s*\([^)]*\)/g, "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
  );

export const courseSchema = z.object({
  search: z.object({
    results: z.array(
      z.object({
        courseCode: z.string(),
        changes: z.array(
          z.object({
            code: z.string(),
            decisionDate: z.string().transform((time) => time.slice(0, "2025-01-15".length)),
            oldValue: changedNames,
            newValue: changedNames,
            /** Names the round, such as "[Course round 1]". */
            presInfo: z.string().nullable(),
          }),
        ),
        courseRounds: z.array(
          z.object({
            round: z.number().int(),
            cancelled: z.number(),
            blockSchedule: z.string().nullable(),
            /** Places on the round, or -1 when it takes everyone who qualifies. */
            maxAmount: z.number().int(),
            moments: z.array(
              z.object({
                mCode: z.string(),
                credit: z.number().nullable(),
                distribution: z.array(z.object({ code: z.string(), credit: z.number().nullable() })),
                /** The day, half and place of each exam, such as "15 Jan 2025 pm J". One without a day has only the rest. */
                examOccasions: z.array(z.object({ exam: z.string(), cancelled: z.number() })),
              }),
            ),
            examiners: z.array(z.object({ fName: z.string(), lName: z.string() })),
          }),
        ),
      }),
    ),
  }),
});

let nextRequestAt = 0;

/** Waits for this request's turn, {@link REQUEST_INTERVAL_MS} after the one before it. */
async function takeTurn() {
  const now = Date.now();
  const turn = Math.max(now, nextRequestAt);
  nextRequestAt = turn + REQUEST_INTERVAL_MS;
  await sleep(turn - now);
}

async function get<T>(apiUrl: string, endpoint: string, variables: object, schema: z.ZodType<T>): Promise<T> {
  const url = `${apiUrl}/${endpoint}/?variables=${encodeURIComponent(JSON.stringify(variables))}`;
  try {
    return await retry(
      async () => {
        await takeTurn();
        const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) {
          const body = (await response.text()).slice(0, ERROR_BODY_LENGTH);
          throw new Error(`${response.status} ${response.statusText}: ${body}`);
        }
        return schema.parse(await response.json());
      },
      {
        attempts: RETRIES,
        delay: (attempt) => RETRY_DELAY_MS * 2 ** (attempt - 1),
        onRetry: (error, delay) =>
          console.warn(`GET ${url} failed, retrying in ${delay / 1000} s: ${error instanceof Error ? error.message : String(error)}`),
      },
    );
  } catch (error) {
    throw new Error(`GET ${url} failed`, { cause: error });
  }
}

const trackOf = (moment: Moment) => moment.momentSpecialisation?.concName?.trim() || null;

export function toChoices(moments: readonly Moment[]): PlanChoice[] {
  const groupings = new Map(moments.flatMap((m) => m.momentGroupings.map((g) => [g.varId, g] as const)));
  return [...groupings.values()]
    .map((g) => ({
      id: g.varId,
      kind: CHOICE_KINDS[g.cl] ?? "other",
      // Some descriptions carry inline HTML such as <i>, and some run a number into the next word.
      text:
        g.benamning
          .replace(/<[^>]*>/g, "")
          .replace(/(\d)(?=[a-z])/g, "$1 ")
          .replace(/\s+/g, " ")
          .replace(/^[\s-]*$/, "")
          .trim() || null,
      minCourses: g.req_Courses || null,
      minCredits: g.req_Cred || null,
    }))
    .toSorted((a, b) => a.id - b.id);
}

/** One course per plan entry. A plan lists each module of a course as its own row, once per study period it has credits in. */
export function toCourses(moments: readonly Moment[]): Omit<PlanCourse, "examiners" | "modules" | "seats">[] {
  const groups = Map.groupBy(
    moments.filter((m) => !m.cancelled),
    (m) => m.ppId,
  );
  const courses = [...groups.values()].map((group) => {
    const first = group[0]!;
    const rows = [...new Map(group.map((m) => [`${m.moduleCode}|${m.studyPerodId}`, m])).values()];
    const byPeriod = Map.groupBy(
      rows.filter((m) => m.momentCredit),
      (m) => periodOf(m.studyPerodId),
    );
    const periods = STUDY_PERIODS.filter((p) => byPeriod.has(p));
    const periodCredits = periods.map((p) => tenths((byPeriod.get(p) ?? []).reduce((sum, m) => sum + (m.momentCredit ?? 0), 0)));
    const blocks = new Set(group.flatMap((m) => m.blockSchedule?.trim() || []));
    const themes = new Map(
      group.flatMap((m) =>
        m.momentThemes.flatMap((t) => (THEME_NAMES[t.theme] && t.themeCredit ? [[THEME_NAMES[t.theme]!, t.themeCredit] as const] : [])),
      ),
    );
    return {
      code: first.courseCode,
      name: first.courseName.trim(),
      credits: tenths(periodCredits.reduce((sum, credits) => sum + credits, 0)),
      periods,
      periodCredits,
      rule: first.rule,
      track: trackOf(first),
      block: [...blocks].join(", ") || null,
      choices: [...new Set(group.flatMap((m) => m.momentGroupings.map((g) => g.varId)))].toSorted((a, b) => a - b),
      themes: [...themes].map(([theme, credits]) => ({ theme, credits })).toSorted((a, b) => a.theme.localeCompare(b.theme)),
    };
  });
  // The API returns the entries of a course listed under several tracks in a different order each time.
  return courses.toSorted(
    (a, b) =>
      comparePeriods(a.periods, b.periods) ||
      a.code.localeCompare(b.code) ||
      (a.track ?? "").localeCompare(b.track ?? "") ||
      a.rule.localeCompare(b.rule),
  );
}

/** A programme can lead to several degrees that ask the same. Each theme keeps its largest demand, and each list of courses shows once. */
export function toRequirements(syllabus: Syllabus): PlanRequirement[] {
  const themeCredits = Map.groupBy(
    (syllabus.degreeWithDegreeRequirements ?? []).filter((r) => THEME_REQUIREMENTS[r.reqCode] && r.reqCredit),
    (r) => THEME_REQUIREMENTS[r.reqCode]!,
  );
  const lists = Map.groupBy(syllabus.degreeWithDegreeSpecRequirements ?? [], (r) => r.degreeSpecId);
  const courseLists = new Set([...lists.values()].map((rows) => [...new Set(rows.map((r) => r.courseCode))].toSorted().join()));
  return [
    ...[...themeCredits]
      .map(([theme, rows]) => ({ kind: "theme" as const, theme, minCredits: Math.max(...rows.map((r) => r.reqCredit ?? 0)) }))
      .toSorted((a, b) => a.theme.localeCompare(b.theme)),
    ...[...courseLists].toSorted().map((codes) => ({ kind: "courses" as const, courses: codes.split(","), minCourses: 1 })),
  ];
}

/**
 * The degree requirements of a programme, the master's programmes it leads on to, and its prerequisites, from its
 * syllabus for `academicYear` or the newest one before it. Empty when it has none.
 */
async function syllabusOf(
  apiUrl: string,
  code: string,
  academicYear: string,
): Promise<Pick<ProgrammePlan, "requirements" | "masters" | "prerequisites">> {
  const start = startYearOf(academicYear);
  for (let year = start; year >= start - SYLLABUS_YEARS_BACK; year--) {
    const { search } = await get(apiUrl, "Syllabuses", { language: "en", acYear: `${year}/${year + 1}`, pCode: code }, syllabusSchema);
    const [syllabus] = search.results;
    if (!syllabus) continue;
    const masters = (syllabus.accreditations?.forMastersProgramme ?? []).map((m) => m.masterCode);
    return {
      requirements: toRequirements(syllabus),
      masters: [...new Set(masters)].toSorted(),
      prerequisites: paragraphsOf(syllabus.prerequisites ?? ""),
    };
  }
  return { requirements: [], masters: [], prerequisites: [] };
}

type SyllabusRound = CourseRound & Pick<PlanCourse, "modules" | "seats">;

type CourseSyllabus = z.infer<typeof courseSchema>["search"]["results"][number];
type Round = CourseSyllabus["courseRounds"][number];

const periodsOf = (round: Round) => {
  const periods = new Set(round.moments.flatMap((m) => m.distribution.filter((d) => d.credit).map((d) => periodOf(d.code))));
  return STUDY_PERIODS.filter((p) => periods.has(p));
};
/** By name, since the API gives them in no fixed order. */
const inOrder = (names: readonly string[]) => names.toSorted((a, b) => a.localeCompare(b, "sv"));
const examinersOf = (round: Round) => inOrder(round.examiners.map((e) => `${e.fName} ${e.lName}`.trim()));

/** The rounds of a course that run, as the planner reads them. */
export const toRounds = (course: CourseSyllabus | undefined): SyllabusRound[] =>
  (course?.courseRounds ?? [])
    .filter((r) => !r.cancelled)
    .map((round) => ({
      periods: periodsOf(round),
      block: round.blockSchedule?.trim() || null,
      examiners: examinersOf(round),
      modules: round.moments.map((m) => ({ code: m.mCode, credits: m.credit ?? 0 })),
      seats: round.maxAmount > 0 ? round.maxAmount : null,
    }));

/** The API writes "Okt" and "Maj" in English too. */
const MONTHS = ["jan", "feb", "mar", "apr", "maj|may", "jun", "jul", "aug", "sep", "okt|oct", "nov", "dec"].map(
  (names) => new RegExp(`^(${names})`, "i"),
);

/** The day of an exam such as "15 Jan 2025 pm J", or null for one that names no day of the calendar. */
function examDay(exam: string): string | null {
  const [, day = "", monthName = "", year] = /^\s*(\d{1,2}) (\p{L}+)\.? (\d{4})\b/u.exec(exam) ?? [];
  const month = MONTHS.findIndex((name) => name.test(monthName)) + 1;
  const date = z.iso.date().safeParse(`${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`);
  return date.success ? date.data : null;
}

type ExaminerChange = CourseSyllabus["changes"][number];

const haveSameNames = (a: readonly string[], b: readonly string[]) => normalize(a.toSorted().join()) === normalize(b.toSorted().join());

/**
 * Who examined a round, first to last, by undoing its changes from the examiners it has now. The log does not order the
 * changes of a day, so each must lead to the examiner that the later ones start from. When none does, the log misses a
 * change or disagrees with the round, and the examiner found so far counts from the start.
 */
function examinerHistory(examiners: string[], changes: readonly ExaminerChange[]): ExaminedRound["examiners"] {
  const history: ExaminedRound["examiners"] = [];
  const left = changes.toSorted(
    (a, b) => b.decisionDate.localeCompare(a.decisionDate) || a.oldValue.join().localeCompare(b.oldValue.join()),
  );
  let names = examiners;
  while (left[0]) {
    const day = left[0].decisionDate;
    const index = left.findIndex((c) => c.decisionDate === day && haveSameNames(c.newValue, names));
    const [change] = index < 0 ? [] : left.splice(index, 1);
    // A change from nobody is of a round that got its first examiner.
    if (!change?.oldValue.length) break;
    history.unshift({ from: day, names });
    names = inOrder(change.oldValue);
  }
  // Of several changes in a day only the last counts, and some lead back to the same examiner.
  const lasting = [{ names }, ...history].filter(({ from }, i, all) => !from || from !== all[i + 1]?.from);
  return lasting.filter((entry, i) => entry.names.join() !== lasting[i - 1]?.names.join());
}

/**
 * Who examined each round of a course that ran in an academic year, and when its exams were. Leaves out an exam whose
 * day it cannot read, and passes it to `onUnreadable`.
 */
export function toExaminedRounds(course: CourseSyllabus | undefined, onUnreadable?: (exam: string) => void): ExaminedRound[] {
  const changes = (course?.changes ?? []).filter((c) => c.code === EXAMINER_CHANGE);
  return (course?.courseRounds ?? [])
    .filter((r) => !r.cancelled)
    .toSorted((a, b) => a.round - b.round)
    .map((round) => {
      // Many exams have no day, only a half and a place, such as "am J".
      const dated = round.moments.flatMap((m) => m.examOccasions.filter((o) => !o.cancelled && /\d/.test(o.exam)));
      const days = dated.flatMap(({ exam }) => {
        const day = examDay(exam);
        if (!day) onUnreadable?.(exam);
        return day ?? [];
      });
      return {
        periods: periodsOf(round),
        exams: [...new Set(days)].toSorted(),
        examiners: examinerHistory(
          examinersOf(round),
          changes.filter((c) => Number(/\d+/.exec(c.presInfo ?? "")?.[0]) === round.round),
        ),
      };
    })
    .toSorted((a, b) => comparePeriods(a.periods, b.periods));
}

type Syllabi = ReadonlyMap<string, CourseSyllabus | undefined>;

/** The syllabus of each course in an academic year, by code. A course without one has none, and one that failed is missing. */
async function syllabiOf(
  { API_URL, CONCURRENCY }: Pick<Env, "API_URL" | "CONCURRENCY">,
  academicYear: string,
  codes: readonly string[],
): Promise<Syllabi> {
  console.log(`Fetching ${codes.length} course syllabi for ${academicYear}`);
  const syllabi = await readMost(
    codes,
    CONCURRENCY,
    (error) => console.warn(error instanceof Error ? error.message : String(error)),
    async (code) => {
      const filter = { acYear: { _eq: academicYear }, courseCode: { _eq: code } };
      const { search } = await get(API_URL, "PewCourses", { language: "en", filter }, courseSchema);
      return [code, search.results.find((c) => c.courseCode === code)] as const;
    },
  );
  return new Map(syllabi);
}

const keyOf = ({ code, academicYear }: Pick<ExaminedCourseYear, "code" | "academicYear">) => `${code} ${academicYear}`;

const hasExaminers = ({ rounds }: ExaminedCourseYear) => rounds.some((r) => r.examiners.some(({ names }) => names.length > 0));

/**
 * Writes who examined each listed course since the first year, taking the current year's from `current`. Fetches the
 * previous year while it is open, and only what the file lacks of closed ones. It writes the file after each year, so a
 * run that fails leaves the finished years to the next.
 */
export async function updateExaminers(
  env: Pick<Env, "API_URL" | "CONCURRENCY" | "EXAMINERS_FILE" | "ACADEMIC_YEAR">,
  listed: readonly { courseCode: string; acYear: string }[],
  current: Syllabi,
  today: Date,
): Promise<void> {
  const file = await readOptionalJson(env.EXAMINERS_FILE, examinersFileSchema);
  const known = new Map(file?.courseYears.map((courseYear) => [keyOf(courseYear), courseYear]));
  const currentStart = startYearOf(env.ACADEMIC_YEAR);
  const openYears = isPreviousYearOpen(today) ? [currentStart, currentStart - 1] : [currentStart];
  for (let academicYear = currentStart; academicYear >= FIRST_START_YEAR; academicYear--) {
    const isOpen = openYears.includes(academicYear);
    const codes = listed
      .filter((row) => startYearOf(row.acYear) === academicYear)
      .map((row) => row.courseCode)
      .filter((code) => isOpen || !known.has(keyOf({ code, academicYear })))
      .toSorted();
    if (!codes.length) continue;
    const syllabi = academicYear === currentStart ? current : await syllabiOf(env, academicYearOf(academicYear), codes);
    const unreadable: string[] = [];
    const read = [...syllabi].map(([code, syllabus]) => ({
      code,
      academicYear,
      rounds: toExaminedRounds(syllabus, (exam) => unreadable.push(`${code} "${exam}"`)),
    }));
    checkExaminers(academicYear, isOpen ? read : [...known.values(), ...read].filter((c) => c.academicYear === academicYear), unreadable);
    for (const courseYear of read) {
      const stored = known.get(keyOf(courseYear));
      // The API at times answers without the rounds that it had before.
      if (stored && hasExaminers(stored) && !hasExaminers(courseYear)) console.warn(`Kept the examiners of ${keyOf(stored)}: none now`);
      else known.set(keyOf(courseYear), courseYear);
    }
    const courseYears = [...known.values()].toSorted((a, b) => a.code.localeCompare(b.code) || a.academicYear - b.academicYear);
    await writeJsonLines(env.EXAMINERS_FILE, {}, "courseYears", courseYears);
  }
  console.log(`Wrote the examiners of ${known.size} course years to ${env.EXAMINERS_FILE}`);
}

/** Warns of each unreadable exam day, and throws when they or the courses without rounds are too many to be mistakes in single courses. */
function checkExaminers(academicYear: number, courseYears: readonly ExaminedCourseYear[], unreadable: readonly string[]) {
  for (const exam of unreadable) console.warn(`Exam day not read: ${exam}`);
  const days = courseYears.flatMap((c) => c.rounds.flatMap((r) => r.exams)).length;
  if (unreadable.length > Math.max(1, days * MAX_UNREADABLE_DAYS)) {
    throw new Error(`Could not read ${unreadable.length} exam days in ${academicYearOf(academicYear)}`);
  }
  const withRounds = courseYears.filter(({ rounds }) => rounds.length).length;
  if (withRounds < courseYears.length * MIN_COURSES_WITH_ROUNDS) {
    throw new Error(`Only ${withRounds} of ${courseYears.length} courses have rounds in ${academicYearOf(academicYear)}`);
  }
}

/** Every row of a list index, over all academic years the API holds, a page at a time. */
async function listAll<T>(apiUrl: string, index: string, row: z.ZodType<T>) {
  const rows: T[] = [];
  for (;;) {
    const { info, results } = await get(
      apiUrl,
      "list",
      { size: LIST_SIZE, from: rows.length, language: "en", indexes: [index] },
      pageSchema(row),
    );
    rows.push(...results);
    if (!results.length || rows.length >= info.count) return rows;
  }
}

const byAcademicYear = (a: { acYear: string }, b: { acYear: string }) => a.acYear.localeCompare(b.acYear);

/** The English and Swedish names of each code, from the newest academic year that has it, by code. */
function newestNames(rows: readonly (z.infer<typeof nameRowSchema> & { code: string })[]) {
  const newest = new Map(rows.toSorted(byAcademicYear).map((row) => [row.code, row]));
  return [...newest.values()]
    .map(({ code, name, nameAlt }) => ({ code, en: name.trim(), sv: nameAlt?.trim() || name.trim() }))
    .toSorted((a, b) => a.code.localeCompare(b.code));
}

/**
 * The names of each course in the course list, and the newest academic year whose syllabus offers the course
 * without discontinuing it. That year is null when every syllabus discontinues it.
 */
export function toCourseNames(rows: readonly z.infer<typeof courseNameRowSchema>[]): NamesFile["courses"] {
  const lastOffered = new Map(
    rows
      .filter((row) => !row.discont)
      .toSorted(byAcademicYear)
      .map((row) => [row.courseCode, row.acYear]),
  );
  return newestNames(rows.map((row) => ({ ...row, code: row.courseCode }))).map((course) => ({
    ...course,
    lastOffered: lastOffered.get(course.code) ?? null,
  }));
}

/** The course list, and the names of every course and programme. */
async function fetchNames(apiUrl: string) {
  const [courses, programmes] = await Promise.all([
    listAll(apiUrl, "PewCourses", courseNameRowSchema),
    listAll(apiUrl, "PewStudyprogrammes", programmeNameRowSchema),
  ]);
  const names: NamesFile = {
    programmes: Object.fromEntries(newestNames(programmes.map((p) => ({ ...p, code: p.programCode }))).map(({ code, ...n }) => [code, n])),
    courses: toCourseNames(courses),
  };
  if (names.courses.length < MIN_COURSE_NAMES) throw new Error(`Only ${names.courses.length} course names`);
  return { listed: courses, names };
}

/** Every programme plan of `academicYear` with its syllabus, without examiners. Records the name of each rule in `ruleNames`. */
async function plansOf(env: Env, academicYear: string, ruleNames: Map<string, string>) {
  const { results } = await get(
    env.API_URL,
    "list",
    { size: LIST_SIZE, language: "en", indexes: ["PewStudyprogrammes"], filter: { acYear: { _eq: academicYear } } },
    listSchema,
  );
  const listed = results.filter((p) => p.acYear === academicYear).toSorted((a, b) => a.programCode.localeCompare(b.programCode));
  if (listed.length < MIN_PROGRAMMES) throw new Error(`Only ${listed.length} programmes for ${academicYear}`);
  console.log(`Fetching ${listed.length} programme plans for ${academicYear}`);

  const programmes = await mapConcurrent(listed, env.CONCURRENCY, async ({ programCode, name }) => {
    const filter = { acYear: { _eq: academicYear }, programCode: { _eq: programCode } };
    const [{ search }, syllabus] = await Promise.all([
      get(env.API_URL, "PewStudyprogrammes", { language: "en", filter }, programmeSchema),
      syllabusOf(env.API_URL, programCode, academicYear),
    ]);
    const plan = search.results.find((r) => r.programCode === programCode);
    if (!plan) throw new Error(`No plan for ${programCode} in ${academicYear}`);
    for (const moment of plan.yearClasses.flatMap((y) => y.courseMoments)) ruleNames.set(moment.rule, moment.ruleName.trim());
    const years = Map.groupBy(plan.yearClasses, (y) => y.grade);
    return {
      academicYear,
      code: programCode,
      name: name.trim(),
      choices: toChoices(plan.yearClasses.flatMap((y) => y.courseMoments)),
      ...syllabus,
      years: [...years]
        .map(([year, classes]) => ({ year, courses: toCourses(classes.flatMap((c) => c.courseMoments)) }))
        .filter((y) => y.courses.length)
        .toSorted((a, b) => a.year - b.year),
    };
  });
  return programmes.filter((p) => p.years.length);
}

async function main() {
  const env = parseEnv();
  const listing = fetchNames(env.API_URL);
  const ruleNames = new Map<string, string>();
  const plans = [];
  // One academic year at a time, so the API sees no more than `CONCURRENCY` requests at once.
  for (let start = FIRST_START_YEAR; start <= startYearOf(env.ACADEMIC_YEAR); start++) {
    plans.push(...(await plansOf(env, academicYearOf(start), ruleNames)));
  }

  const current = plans.filter((p) => p.academicYear === env.ACADEMIC_YEAR);
  const { listed, names } = await listing;
  const planned = current.flatMap((p) => p.years.flatMap((y) => y.courses.map((c) => c.code)));
  const offered = listed.filter((row) => row.acYear === env.ACADEMIC_YEAR).map((row) => row.courseCode);
  const syllabi = await syllabiOf(env, env.ACADEMIC_YEAR, [...new Set([...planned, ...offered])].toSorted());
  const rounds = new Map([...syllabi].map(([code, syllabus]) => [code, toRounds(syllabus)]));

  const file: ProgrammePlansFile = {
    academicYear: env.ACADEMIC_YEAR,
    ruleNames: Object.fromEntries([...ruleNames].toSorted(([a], [b]) => a.localeCompare(b))),
    programmes: plans.map((plan) => ({
      ...plan,
      years: plan.years.map(({ year, courses }) => ({
        year,
        courses: courses.map((course) => {
          // Only the current year's rounds are fetched. Earlier rounds keep no examiners or seats.
          const round = plan.academicYear === env.ACADEMIC_YEAR ? roundOf(course, rounds.get(course.code) ?? []) : null;
          return {
            ...course,
            examiners: [...(round?.examiners ?? [])],
            modules: [...(round?.modules ?? [])],
            seats: round?.seats ?? null,
          };
        }),
      })),
    })),
  };
  const { programmes: lines, ...head } = file;
  await writeJsonLines(env.OUT_FILE, head, "programmes", lines);
  console.log(`Wrote ${file.programmes.length} programme plans to ${env.OUT_FILE}`);

  const { courses, ...namesHead } = names;
  await writeJsonLines(env.NAMES_FILE, namesHead, "courses", courses);
  console.log(
    `Wrote the names of ${courses.length} courses and ${Object.keys(namesHead.programmes).length} programmes to ${env.NAMES_FILE}`,
  );

  await updateExaminers(env, listed, syllabi, new Date());
}

if (import.meta.main) await main();
