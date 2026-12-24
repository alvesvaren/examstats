import type { ReactNode } from "react";
import { GradeBar } from "@/components/grade";
import { DistributionMark } from "@/components/marks";
import { MetricLabel } from "@/components/metric-label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CatalogCourse } from "@/domain/catalog";
import type { latestExam } from "@/domain/course-stats";
import { ANSWER_SCALE, answerFrequencies } from "@/domain/evaluation";
import { gradeSpreadOf } from "@/domain/grades";
import { spreadOf } from "@/domain/spread";
import { useMessages } from "@/hooks/use-messages";

interface StatStripProps {
  course: CatalogCourse;
  latest: ReturnType<typeof latestExam>;
  /** The seats of this year's rounds that limit them, in words. Empty when none does. */
  seats: string;
}

/** The numbers a course is judged by. The gaps show the background as lines between the cells, in however many rows they take. */
export function StatStrip({ course, latest, seats }: StatStripProps) {
  const t = useMessages();
  const gradeSpread = gradeSpreadOf(course.recentGrades);
  const { overall } = course.surveyAnswers;
  return (
    <dl className="flex flex-wrap gap-px overflow-hidden rounded-lg border bg-border bg-clip-padding">
      <Stat
        label={<MetricLabel metric="passRate">{t.course.passRate}</MetricLabel>}
        value={t.format.percent(course.passRate)}
        detail={<GradeBar grades={course.recentGrades} label={t.metrics.recent} className="mt-1 w-full" />}
      />
      <Stat
        label={<MetricLabel metric="averageGrade">{t.course.averageGrade}</MetricLabel>}
        value={t.format.grade(course.averageGrade)}
        detail={gradeSpread && t.medianAndSd(gradeSpread.median, gradeSpread.sd)}
      />
      <Stat
        label={<MetricLabel metric="attemptsPerYear">{t.course.attemptsPerYear}</MetricLabel>}
        value={t.format.count(course.attemptsPerYear)}
        detail={seats}
      />
      <Stat
        label={t.course.latestExam}
        value={t.format.percent(latest?.passRate ?? null)}
        detail={latest && `${t.format.day(latest.date)} · ${t.attempts(latest.attempts)}`}
      />
      <Stat
        label={<MetricLabel metric="rating">{t.survey.questions.overall.short}</MetricLabel>}
        value={t.format.score(course.rating)}
        scale={course.rating !== null && `/ ${ANSWER_SCALE.max}`}
        detail={overall && <RatingMark answers={overall} />}
      />
    </dl>
  );
}

/** How the answers behind the rating spread, as wide as the grade bar of the pass rate. */
function RatingMark({ answers }: { answers: readonly number[] }) {
  const t = useMessages();
  const frequencies = answerFrequencies(answers);
  const spread = spreadOf(frequencies);
  const summary = spread && t.spread(spread);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} aria-label={summary ?? undefined} className="-my-2 mt-1 flex h-6 items-center">
          <DistributionMark frequencies={frequencies} {...ANSWER_SCALE} className="w-full" />
        </span>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-1.5 tabular-nums">
        {t.survey.window("overall")}
        <span>{summary}</span>
      </TooltipContent>
    </Tooltip>
  );
}

interface StatProps {
  label: ReactNode;
  value: string;
  /** What the value is out of. */
  scale?: ReactNode;
  detail?: ReactNode;
}

/** Two cells to a row on phones, with the last one on its own, then three, then all in one row. */
function Stat({ label, value, scale, detail }: StatProps) {
  return (
    <div className="flex min-w-0 grow basis-2/5 flex-col gap-1 bg-background p-4 md:basis-[30%] lg:basis-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">
        {value} {scale && <span className="text-base font-normal text-muted-foreground">{scale}</span>}
      </dd>
      {detail && <dd className="text-xs text-muted-foreground tabular-nums">{detail}</dd>}
    </div>
  );
}
