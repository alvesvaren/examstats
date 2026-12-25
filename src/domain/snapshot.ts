import { z } from "zod";
import { partSchema } from "./course-stats.ts";
import { evaluationRoundSchema, surveyAnswersSchema, trendPointSchema } from "./evaluation.ts";
import { examPaperSchema } from "./exam-papers.ts";
import { gradeCountsSchema } from "./grades.ts";
import { namedSchema } from "./names.ts";
import { coursePlacementSchema, publishedPlanInfoSchema, STUDY_PERIODS } from "./programme-plans.ts";

const offeredFields = {
  periods: z.array(z.enum(STUDY_PERIODS)),
  examiners: z.array(z.string()),
};

export const courseDetailSchema = z.object({
  code: z.string(),
  parts: z.array(partSchema),
  evaluations: z.array(evaluationRoundSchema),
  placements: z.array(coursePlacementSchema),
  hasSyllabus: z.boolean(),
  papers: z.array(examPaperSchema),
});

const courseSummarySchema = namedSchema.extend({
  code: z.string(),
  programme: z.string().nullable(),
  recentGrades: gradeCountsSchema,
  attemptsPerYear: z.int(),
  lastResult: z.iso.date().nullable(),
  ended: z.boolean(),
  trend: z.array(trendPointSchema),
  surveyAnswers: surveyAnswersSchema,
  ...offeredFields,
  paperCount: z.int(),
});

/** Course without results on stats.ftek.se: either in this year's plans or an upcoming master's course list. */
const newCourseSchema = namedSchema.extend({
  code: z.string().nullable(),
  ...offeredFields,
  masters: z.array(z.string()),
});

export const snapshotSchema = z.object({
  generatedAt: z.iso.datetime(),
  evaluationsFetchedAt: z.iso.datetime(),
  plans: publishedPlanInfoSchema,
  programmes: z.record(z.string(), namedSchema),
  courses: z.array(courseSummarySchema),
  newCourses: z.array(newCourseSchema),
});

export type CourseDetail = z.infer<typeof courseDetailSchema>;
export type CourseSummary = z.infer<typeof courseSummarySchema>;
export type NewCourse = z.infer<typeof newCourseSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;
