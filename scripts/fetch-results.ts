/** Crawls stats.ftek.se into `data/results.json` with no timestamp so unchanged results produce an unchanged file. */
import { z } from "zod";
import { partsOf, type Part, type ResultsFile } from "../src/domain/course-stats.ts";
import { gradeCountsSchema } from "../src/domain/grades.ts";
import { fetchJson } from "./http.ts";
import { writeJsonLines } from "./io.ts";
import { mapConcurrent } from "./map-concurrent.ts";

const PAGE_SIZE = 1000;
const NO_PROGRAMME = "-";

export const upstreamCourseSchema = z.object({
  courseCode: z.string(),
  courseName: z.string(),
  programShort: z.string(),
  programLong: z.string().optional(),
});
export const upstreamResultsSchema = z.array(gradeCountsSchema.extend({ date: z.iso.date(), type: z.string(), resultId: z.string() }));
type UpstreamCourse = z.infer<typeof upstreamCourseSchema>;

export const toParts = (results: z.infer<typeof upstreamResultsSchema>): Part[] =>
  partsOf(results.map(({ date, type, resultId, ...grades }) => ({ date, type, code: resultId, grades })));

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

export const toCourseHead = ({ courseCode: code, courseName: name, programShort }: UpstreamCourse) => ({
  code,
  name,
  programme: programShort === NO_PROGRAMME ? null : programShort,
});

export const toProgrammes = (upstream: readonly UpstreamCourse[]) =>
  Object.fromEntries(
    upstream
      .filter((c) => c.programShort !== NO_PROGRAMME)
      .map((c) => {
        const long = c.programLong?.trim();
        return [c.programShort, long && long !== NO_PROGRAMME ? sentenceCase(long) : c.programShort] as const;
      })
      .toSorted(([a], [b]) => a.localeCompare(b)),
  );

async function main() {
  const env = z
    .object({
      API_URL: z.url().default("https://stats.ftek.se"),
      OUT_FILE: z.string().default("data/results.json"),
      CONCURRENCY: z.coerce.number().int().positive().default(10),
    })
    .parse(process.env);
  const pageSchema = z.object({ courses: z.array(upstreamCourseSchema) });
  const raw: UpstreamCourse[] = [];
  // Pages start at 0, not 1 as the upstream API docs say.
  for (let page = 0; ; page++) {
    const { courses } = await fetchJson(`${env.API_URL}/courses?sort=courseCode_asc&items=${PAGE_SIZE}&page=${page}`, pageSchema);
    raw.push(...courses);
    if (courses.length < PAGE_SIZE) break;
  }
  const upstream = raw.toSorted((a, b) => a.courseCode.localeCompare(b.courseCode));
  console.log(`Fetched ${upstream.length} courses`);
  const courses: ResultsFile["courses"] = await mapConcurrent(upstream, env.CONCURRENCY, async (course) => ({
    ...toCourseHead(course),
    parts: toParts(await fetchJson(`${env.API_URL}/results/${encodeURIComponent(course.courseCode)}`, upstreamResultsSchema)),
  }));
  const programmes = toProgrammes(upstream);
  await writeJsonLines(env.OUT_FILE, { programmes }, "courses", courses);
  console.log(`Wrote ${courses.length} courses and ${Object.keys(programmes).length} programmes to ${env.OUT_FILE}`);
}

if (import.meta.main) await main();
