/** Fetches Chalmers programme plans (since 2021/2022), syllabi, examiners/seats, and names into `data/`. */
import { z } from "zod";
import type { NamesFile } from "../src/domain/names.ts";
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
import { HEADERS, retry, TIMEOUT_MS } from "./http.ts";
import { writeJsonLines } from "./io.ts";
import { mapConcurrent, readMost } from "./map-concurrent.ts";
import { paragraphsOf } from "./plain-text.ts";

/** Plans for the next academic year replace current ones in July; API history starts in 2021/2022. */
const ACADEMIC_YEAR_START_MONTH = 7;
const FIRST_START_YEAR = 2021;
const LIST_SIZE = 1000;
const MIN_PROGRAMMES = 40;
const MIN_COURSE_NAMES = 1500;
const SYLLABUS_YEARS_BACK = 5;

const PERIOD_CODES: Record<string, StudyPeriod> = { LP1: "LP1", LP2: "LP2", LP3: "LP3", LP4: "LP4", LP5: "Summer" };
const periodOf = (code: string | null) => PERIOD_CODES[code ?? ""] ?? "Other";
const THEME_NAMES: Record<string, Theme> = { MTS: "mts", Environment: "environment" };
const THEME_REQUIREMENTS: Record<string, Theme> = { CRED_MTS: "mts", CRED_MJO: "environment" };
const CHOICE_KINDS: Record<string, PlanChoice["kind"]> = { MAN: "pick", OVER: "exclusive", REC: "recommended" };

const pageSchema = <T>(row: z.ZodType<T>) => z.object({ info: z.object({ count: z.int() }), results: z.array(row) });
const searchSchema = <T>(row: z.ZodType<T>) => z.object({ search: z.object({ results: z.array(row) }) });

const nameRowSchema = z.object({ name: z.string(), nameAlt: z.string().nullable(), acYear: z.string() });
const courseNameRowSchema = nameRowSchema.extend({ courseCode: z.string(), discont: z.enum(["0", "1"]).transform((f) => f === "1") });
const programmeNameRowSchema = nameRowSchema.extend({ programCode: z.string() });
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

export const programmeSchema = searchSchema(
  z.object({
    programCode: z.string(),
    yearClasses: z
      .array(z.looseObject({ grade: z.number().nullable() }))
      .transform((classes) => classes.filter((c) => c.grade !== null))
      .pipe(z.array(z.object({ grade: z.int().positive(), courseMoments: z.array(momentSchema) }))),
  }),
);

export const syllabusSchema = searchSchema(
  z.object({
    degreeWithDegreeRequirements: z.array(z.object({ reqCode: z.string(), reqCredit: z.number().nullable() })).nullable(),
    degreeWithDegreeSpecRequirements: z.array(z.object({ degreeSpecId: z.number(), courseCode: z.string() })).nullable(),
    accreditations: z.object({ forMastersProgramme: z.array(z.object({ masterCode: z.string() })) }).nullable(),
    prerequisites: z.string().nullable(),
  }),
);

export const courseSchema = searchSchema(
  z.object({
    courseCode: z.string(),
    courseRounds: z.array(
      z.object({
        cancelled: z.number(),
        blockSchedule: z.string().nullable(),
        maxAmount: z.int(),
        moments: z.array(
          z.object({
            mCode: z.string(),
            credit: z.number().nullable(),
            distribution: z.array(z.object({ code: z.string(), credit: z.number().nullable() })),
          }),
        ),
        examiners: z.array(z.object({ fName: z.string(), lName: z.string() })),
      }),
    ),
  }),
);

/** Retries with exponential backoff (5s..80s) to outlast transient 403 blocks from GitHub runners. */
async function get<T>(apiUrl: string, endpoint: string, variables: object, schema: z.ZodType<T>): Promise<T> {
  const url = `${apiUrl}/${endpoint}/?variables=${encodeURIComponent(JSON.stringify(variables))}`;
  try {
    return await retry(
      async () => {
        const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${(await response.text()).slice(0, 200)}`);
        return schema.parse(await response.json());
      },
      {
        retries: 6,
        delay: (attempt) => 5_000 * 2 ** (attempt - 1),
        onRetry: (error, ms) =>
          console.warn(`GET ${url} failed, retrying in ${ms / 1000} s: ${error instanceof Error ? error.message : String(error)}`),
      },
    );
  } catch (error) {
    throw new Error(`GET ${url} failed`, { cause: error });
  }
}

export function toChoices(moments: readonly Moment[]): PlanChoice[] {
  const groupings = new Map(moments.flatMap((m) => m.momentGroupings.map((g) => [g.varId, g] as const)));
  return [...groupings.values()]
    .map((g) => ({
      id: g.varId,
      kind: CHOICE_KINDS[g.cl] ?? "other",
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

export function toCourses(moments: readonly Moment[]): Omit<PlanCourse, "examiners" | "modules" | "seats">[] {
  const groups = Map.groupBy(
    moments.filter((m) => !m.cancelled),
    (m) => m.ppId,
  );
  return [...groups.values()]
    .map((group) => {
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
        credits: tenths(periodCredits.reduce((sum, c) => sum + c, 0)),
        periods,
        periodCredits,
        rule: first.rule,
        track: first.momentSpecialisation?.concName?.trim() || null,
        block: [...blocks].join(", ") || null,
        choices: [...new Set(group.flatMap((m) => m.momentGroupings.map((g) => g.varId)))].toSorted((a, b) => a - b),
        themes: [...themes].map(([theme, credits]) => ({ theme, credits })).toSorted((a, b) => a.theme.localeCompare(b.theme)),
      };
    })
    .toSorted(
      (a, b) =>
        comparePeriods(a.periods, b.periods) ||
        a.code.localeCompare(b.code) ||
        (a.track ?? "").localeCompare(b.track ?? "") ||
        a.rule.localeCompare(b.rule),
    );
}

export function toRequirements(syllabus: z.infer<typeof syllabusSchema>["search"]["results"][number]): PlanRequirement[] {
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

export const toRounds = (
  course: z.infer<typeof courseSchema>["search"]["results"][number] | undefined,
): (CourseRound & Pick<PlanCourse, "modules" | "seats">)[] =>
  (course?.courseRounds ?? [])
    .filter((r) => !r.cancelled)
    .map((round) => {
      const periods = new Set(round.moments.flatMap((m) => m.distribution.filter((d) => d.credit).map((d) => periodOf(d.code))));
      return {
        periods: STUDY_PERIODS.filter((p) => periods.has(p)),
        block: round.blockSchedule?.trim() || null,
        examiners: round.examiners.map((e) => `${e.fName} ${e.lName}`.trim()),
        modules: round.moments.map((m) => ({ code: m.mCode, credits: m.credit ?? 0 })),
        seats: round.maxAmount > 0 ? round.maxAmount : null,
      };
    });

const byAcademicYear = (a: { acYear: string }, b: { acYear: string }) => a.acYear.localeCompare(b.acYear);

function newestNames<T extends z.infer<typeof nameRowSchema>>(rows: readonly T[], codeOf: (row: T) => string) {
  const newest = new Map(rows.toSorted(byAcademicYear).map((row) => [codeOf(row), row]));
  return [...newest]
    .map(([code, { name, nameAlt }]) => ({ code, en: name.trim(), sv: nameAlt?.trim() || name.trim() }))
    .toSorted((a, b) => a.code.localeCompare(b.code));
}

export function toCourseNames(rows: readonly z.infer<typeof courseNameRowSchema>[]): NamesFile["courses"] {
  const lastOffered = new Map(
    rows
      .filter((row) => !row.discont)
      .toSorted(byAcademicYear)
      .map((row) => [row.courseCode, row.acYear]),
  );
  return newestNames(rows, (r) => r.courseCode).map((course) => ({ ...course, lastOffered: lastOffered.get(course.code) ?? null }));
}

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
    return {
      requirements: toRequirements(syllabus),
      masters: [...new Set((syllabus.accreditations?.forMastersProgramme ?? []).map((m) => m.masterCode))].toSorted(),
      prerequisites: paragraphsOf(syllabus.prerequisites ?? ""),
    };
  }
  return { requirements: [], masters: [], prerequisites: [] };
}

async function fetchNames(apiUrl: string): Promise<NamesFile> {
  const [courses, programmes] = await Promise.all([
    listAll(apiUrl, "PewCourses", courseNameRowSchema),
    listAll(apiUrl, "PewStudyprogrammes", programmeNameRowSchema),
  ]);
  const names: NamesFile = {
    programmes: Object.fromEntries(newestNames(programmes, (p) => p.programCode).map(({ code, ...n }) => [code, n])),
    courses: toCourseNames(courses),
  };
  if (names.courses.length < MIN_COURSE_NAMES) throw new Error(`Only ${names.courses.length} course names`);
  return names;
}

async function main() {
  const today = new Date();
  const defaultStart = today.getFullYear() - (today.getMonth() + 1 < ACADEMIC_YEAR_START_MONTH ? 1 : 0);
  const env = z
    .object({
      API_URL: z.url().default("https://www.chalmers.se/api"),
      OUT_FILE: z.string().default("data/programme-plans.json"),
      NAMES_FILE: z.string().default("data/names.json"),
      ACADEMIC_YEAR: z
        .string()
        .regex(/^\d{4}\/\d{4}$/)
        .default(academicYearOf(defaultStart)),
      CONCURRENCY: z.coerce.number().int().positive().default(4),
    })
    .parse(process.env);
  const names = fetchNames(env.API_URL);
  const ruleNames = new Map<string, string>();
  const listSchema = z.object({ results: z.array(z.object({ programCode: z.string(), name: z.string(), acYear: z.string() })) });
  const plans = [];

  for (let start = FIRST_START_YEAR; start <= startYearOf(env.ACADEMIC_YEAR); start++) {
    const academicYear = academicYearOf(start);
    const { results } = await get(
      env.API_URL,
      "list",
      { size: LIST_SIZE, language: "en", indexes: ["PewStudyprogrammes"], filter: { acYear: { _eq: academicYear } } },
      listSchema,
    );
    const listed = results.filter((p) => p.acYear === academicYear).toSorted((a, b) => a.programCode.localeCompare(b.programCode));
    if (listed.length < MIN_PROGRAMMES) throw new Error(`Only ${listed.length} programmes for ${academicYear}`);
    console.log(`Fetching ${listed.length} programme plans for ${academicYear}`);
    const yearPlans = await mapConcurrent(listed, env.CONCURRENCY, async ({ programCode, name }) => {
      const [{ search }, syllabus] = await Promise.all([
        get(
          env.API_URL,
          "PewStudyprogrammes",
          { language: "en", filter: { acYear: { _eq: academicYear }, programCode: { _eq: programCode } } },
          programmeSchema,
        ),
        syllabusOf(env.API_URL, programCode, academicYear),
      ]);
      const plan = search.results.find((r) => r.programCode === programCode);
      if (!plan) throw new Error(`No plan for ${programCode} in ${academicYear}`);
      const allMoments = plan.yearClasses.flatMap((y) => y.courseMoments);
      for (const m of allMoments) ruleNames.set(m.rule, m.ruleName.trim());
      return {
        academicYear,
        code: programCode,
        name: name.trim(),
        choices: toChoices(allMoments),
        ...syllabus,
        years: [...Map.groupBy(plan.yearClasses, (y) => y.grade)]
          .map(([year, classes]) => ({ year, courses: toCourses(classes.flatMap((c) => c.courseMoments)) }))
          .filter((y) => y.courses.length)
          .toSorted((a, b) => a.year - b.year),
      };
    });
    plans.push(...yearPlans.filter((p) => p.years.length));
  }

  const currentCodes = [
    ...new Set(
      plans.filter((p) => p.academicYear === env.ACADEMIC_YEAR).flatMap((p) => p.years.flatMap((y) => y.courses.map((c) => c.code))),
    ),
  ].toSorted();
  console.log(`Fetching ${currentCodes.length} course syllabi for their examiners and seats`);
  const rounds = new Map(
    await readMost(
      currentCodes,
      env.CONCURRENCY,
      (error) => console.warn(error instanceof Error ? error.message : String(error)),
      async (code) => {
        const { search } = await get(
          env.API_URL,
          "PewCourses",
          { language: "en", filter: { acYear: { _eq: env.ACADEMIC_YEAR }, courseCode: { _eq: code } } },
          courseSchema,
        );
        return [code, toRounds(search.results.find((c) => c.courseCode === code))] as const;
      },
    ),
  );

  const file: ProgrammePlansFile = {
    academicYear: env.ACADEMIC_YEAR,
    ruleNames: Object.fromEntries([...ruleNames].toSorted(([a], [b]) => a.localeCompare(b))),
    programmes: plans.map((plan) => ({
      ...plan,
      years: plan.years.map(({ year, courses }) => ({
        year,
        courses: courses.map((course) => {
          const round = plan.academicYear === env.ACADEMIC_YEAR ? roundOf(course, rounds.get(course.code) ?? []) : null;
          return { ...course, examiners: [...(round?.examiners ?? [])], modules: [...(round?.modules ?? [])], seats: round?.seats ?? null };
        }),
      })),
    })),
  };
  const { programmes, ...head } = file;
  await writeJsonLines(env.OUT_FILE, head, "programmes", programmes);
  console.log(`Wrote ${programmes.length} programme plans to ${env.OUT_FILE}`);
  const { courses, ...namesHead } = await names;
  await writeJsonLines(env.NAMES_FILE, namesHead, "courses", courses);
  console.log(
    `Wrote the names of ${courses.length} courses and ${Object.keys(namesHead.programmes).length} programmes to ${env.NAMES_FILE}`,
  );
}

if (import.meta.main) await main();
