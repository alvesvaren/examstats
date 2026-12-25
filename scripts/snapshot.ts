/** Builds static `public/data` files offline from the committed files in `data/`. */
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { hasEnded, resultsFileSchema, summarizeCourse, type ResultsFile } from "../src/domain/course-stats.ts";
import { eligibilityFileSchema, guideCourses, type EligibilityFile } from "../src/domain/eligibility.ts";
import {
  compareRounds,
  evaluationFileSchema,
  ratedRounds,
  ratingTrend,
  surveyAnswersOf,
  type EvaluationFile,
} from "../src/domain/evaluation.ts";
import {
  examPapersFileSchema,
  papersByCourse,
  papersOf,
  sharedExamsFileSchema,
  type ExamPapersFile,
  type SharedExamsFile,
} from "../src/domain/exam-papers.ts";
import { nameOf, namesFileSchema, type NamesFile } from "../src/domain/names.ts";
import {
  allCourses,
  cohortPlans,
  courseThisYear,
  isThesis,
  placementsByCourse,
  programmePlansFileSchema,
  startYearOf,
  type ProgrammePlan,
  type ProgrammePlansFile,
  type PublishedPlan,
} from "../src/domain/programme-plans.ts";
import type { CourseDetail, NewCourse, Snapshot } from "../src/domain/snapshot.ts";
import { upcomingMasters, upcomingMastersFileSchema, type UpcomingMastersFile } from "../src/domain/upcoming-masters.ts";
import { readJson, readOptionalJson } from "./io.ts";
import { mapConcurrent } from "./map-concurrent.ts";

export interface SnapshotInputs {
  results: ResultsFile;
  evaluations: EvaluationFile;
  plans: ProgrammePlansFile;
  names: NamesFile;
  upcoming: UpcomingMastersFile | null;
  eligibility: EligibilityFile;
  exams: ExamPapersFile;
  sharedExams: SharedExamsFile;
}

/** Joins the committed `data/` files into what the app reads. Reads no clock and does no I/O. */
export function buildSnapshot(
  { results, evaluations, plans, names, upcoming: upcomingFile, eligibility, exams, sharedExams }: SnapshotInputs,
  today: Date,
) {
  const courseNames = new Map(names.courses.map(({ code, ...n }) => [code, n]));
  const programmeCodes = new Set([...Object.keys(results.programmes), ...Object.keys(names.programmes)]);
  const { programmes: programmePlans, ...planInfo } = plans;
  const currentPlans = programmePlans.filter((p) => p.academicYear === planInfo.academicYear);
  const placements = placementsByCourse(currentPlans, planInfo.ruleNames);
  const upcoming =
    upcomingFile && upcomingFile.academicYear > planInfo.academicYear ? upcomingMasters(upcomingFile, currentPlans, names.courses) : null;
  const starts = [...new Set(programmePlans.map((p) => startYearOf(p.academicYear)))].toSorted((a, b) => a - b);
  const roundsByCode = Map.groupBy(evaluations.rounds, (r) => r.code);
  const papersByCode = papersByCourse(exams.papers, sharedExams.exams);
  const latestSurveyYear = Math.max(...evaluations.rounds.map((r) => r.academicYear));

  const courses: Snapshot["courses"] = [];
  const details: CourseDetail[] = [];
  for (const { parts, name, ...course } of results.courses) {
    const allRounds = (roundsByCode.get(course.code) ?? []).map(({ code: _, ...round }) => round).toSorted(compareRounds);
    const rounds = ratedRounds(allRounds, latestSurveyYear);
    const coursePlacements = placements.get(course.code) ?? [];
    const listed = courseNames.get(course.code);
    const papers = papersOf(
      (papersByCode.get(course.code) ?? []).map(({ code: _, source: __, ...paper }) => paper),
      parts,
    );
    details.push({
      code: course.code,
      parts,
      evaluations: rounds,
      placements: coursePlacements,
      hasSyllabus: listed !== undefined,
      papers,
    });
    const summary = summarizeCourse({ ...course, ...nameOf(listed, name) }, parts, today);
    const discontinued = listed !== undefined && (listed.lastOffered === null || listed.lastOffered < planInfo.academicYear);
    courses.push({
      ...summary,
      ended: hasEnded(summary.lastResult, { planned: coursePlacements.length > 0, discontinued }, today),
      surveyAnswers: surveyAnswersOf(rounds),
      trend: ratingTrend(allRounds),
      ...courseThisYear(coursePlacements),
      paperCount: papers.length,
    });
  }

  const withResults = new Set(results.courses.map((c) => c.code));
  const plannedNames = new Map(currentPlans.flatMap((p) => allCourses(p).map((c) => [c.code, c.name] as const)));
  const plannedNew: NewCourse[] = [...placements]
    .filter(([code]) => !withResults.has(code))
    .map(([code, coursePlacements]) => ({
      code,
      ...nameOf(courseNames.get(code), plannedNames.get(code) ?? code),
      ...courseThisYear(coursePlacements),
      masters: [],
    }));
  // Leave out theses that only a course list names, since every master's programme lists one.
  const pendingEntries = (upcoming?.plans ?? []).flatMap((plan) =>
    allCourses(plan)
      .filter((c) => c.pending && !isThesis(c))
      .map((course) => ({ master: plan.code, course })),
  );
  const listedNew: NewCourse[] = [...Map.groupBy(pendingEntries, (e) => e.course.code).values()].map((entries) => ({
    code: null,
    ...nameOf(undefined, entries[0]!.course.name),
    periods: [],
    examiners: [],
    masters: [...new Set(entries.map((e) => e.master))],
  }));

  const index: Snapshot = {
    generatedAt: today.toISOString(),
    evaluationsFetchedAt: evaluations.fetchedAt,
    plans: {
      ...planInfo,
      starts: Object.fromEntries(
        [...Map.groupBy(programmePlans, (p) => p.code)].map(([code, dated]) => [
          code,
          dated
            .filter((p) => p.years.some(({ year }) => year === 1))
            .map((p) => startYearOf(p.academicYear))
            .toSorted((a, b) => a - b),
        ]),
      ),
      upcomingMasters: upcoming?.info ?? null,
    },
    programmes: Object.fromEntries(
      [...programmeCodes].toSorted().map((code) => [code, nameOf(names.programmes[code], results.programmes[code] ?? code)]),
    ),
    courses,
    newCourses: [...plannedNew, ...listedNew],
  };
  const publish = (plan: ProgrammePlan): PublishedPlan => ({
    ...plan,
    ...nameOf(names.programmes[plan.code], plan.name),
    years: plan.years.map((year) => ({
      ...year,
      courses: year.courses.map((course) => ({ ...course, ...nameOf(courseNames.get(course.code), course.name) })),
    })),
  });
  const published = new Map(starts.map((start) => [start, cohortPlans(programmePlans, start).map(publish)]));
  if (upcoming) published.set(startYearOf(upcoming.info.academicYear), upcoming.plans.map(publish));
  const guideNames = Object.fromEntries(
    guideCourses(eligibility.masters).flatMap(({ codes }) =>
      codes.flatMap((code) => (courseNames.has(code) ? [[code, nameOf(courseNames.get(code), code)] as const] : [])),
    ),
  );
  return { index, courses: details, plans: published, eligibility: { ...eligibility, names: guideNames } };
}

const roundNumbers = (_key: string, value: unknown) =>
  typeof value === "number" && !Number.isInteger(value) ? Math.round(value * 100) / 100 : value;

async function main() {
  const cfg = z
    .object({
      OUT_DIR: z.string().default("public/data"),
      RESULTS_FILE: z.string().default("data/results.json"),
      EVALUATIONS_FILE: z.string().default("data/evaluations.json"),
      PLANS_FILE: z.string().default("data/programme-plans.json"),
      NAMES_FILE: z.string().default("data/names.json"),
      UPCOMING_MASTERS_FILE: z.string().default("data/upcoming-masters.json"),
      ELIGIBILITY_FILE: z.string().default("data/eligibility.json"),
      EXAMS_FILE: z.string().default("data/exams.json"),
      SHARED_EXAMS_FILE: z.string().default("data/shared-exams.json"),
    })
    .parse(process.env);
  const [results, evaluations, plans, names, upcoming, eligibility, exams, sharedExams] = await Promise.all([
    readJson(cfg.RESULTS_FILE, resultsFileSchema),
    readJson(cfg.EVALUATIONS_FILE, evaluationFileSchema),
    readJson(cfg.PLANS_FILE, programmePlansFileSchema),
    readJson(cfg.NAMES_FILE, namesFileSchema),
    readOptionalJson(cfg.UPCOMING_MASTERS_FILE, upcomingMastersFileSchema),
    readJson(cfg.ELIGIBILITY_FILE, eligibilityFileSchema),
    readJson(cfg.EXAMS_FILE, examPapersFileSchema),
    readJson(cfg.SHARED_EXAMS_FILE, sharedExamsFileSchema),
  ]);
  const built = buildSnapshot({ results, evaluations, plans, names, upcoming, eligibility, exams, sharedExams }, new Date());
  const { index, courses, plans: publishedPlans } = built;

  // Write into a staging directory and swap atomically so a crash never leaves half-written data.
  const [tmpDir, oldDir] = [`${cfg.OUT_DIR}.tmp`, `${cfg.OUT_DIR}.old`];
  const [coursesDir, plansDir] = [path.join(tmpDir, "courses"), path.join(tmpDir, "plans")];
  await Promise.all([tmpDir, oldDir].map((dir) => rm(dir, { recursive: true, force: true })));
  await Promise.all([coursesDir, plansDir].map((dir) => mkdir(dir, { recursive: true })));
  const files: [string, string][] = [
    [path.join(tmpDir, "index.json"), JSON.stringify(index, roundNumbers)],
    [path.join(tmpDir, "eligibility.json"), JSON.stringify(built.eligibility)],
    ...courses.map((c): [string, string] => [path.join(coursesDir, `${c.code}.json`), JSON.stringify(c)]),
    ...[...publishedPlans].map(([start, cohort]): [string, string] => [path.join(plansDir, `${start}.json`), JSON.stringify(cohort)]),
  ];
  await mapConcurrent(files, 64, ([file, content]) => writeFile(file, content));
  await rename(cfg.OUT_DIR, oldDir).catch((error: unknown) => {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  });
  await rename(tmpDir, cfg.OUT_DIR);
  await rm(oldDir, { recursive: true, force: true });
  console.log(`Wrote ${courses.length} courses and ${Object.keys(index.programmes).length} programmes to ${cfg.OUT_DIR}`);
}

if (import.meta.main) await main();
