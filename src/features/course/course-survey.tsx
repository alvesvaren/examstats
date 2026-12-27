import { useState } from "react";
import { ChevronRightIcon, ExternalLinkIcon } from "lucide-react";
import { cn } from "cn";
import { DistributionCell } from "@/components/course-cells";
import { DistributionMark } from "@/components/marks";
import { MetricLabel } from "@/components/metric-label";
import { Button } from "@/components/ui/button";
import {
  ANSWER_SCALE,
  OTHER_QUESTIONS,
  answerFrequencies,
  pooledAnswerCounts,
  questionMean,
  summarizeEvaluations,
  type EvaluationRound,
} from "@/domain/evaluation";
import type { ListedSurvey } from "@/domain/snapshot";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { useRowLink } from "@/hooks/use-row-link";
import { SectionTitle } from "./course-sections";
import { ExaminerNames } from "./examiner-names";
import { SurveyTrend } from "./survey-trend";

const QUESTION_GRID = "grid grid-cols-[minmax(0,1fr)_2rem_5rem] items-center gap-x-3";

const periodsLabel = (periods: string | null) => periods?.replace("-", "–") ?? "";
const sumOf = (rounds: readonly EvaluationRound[], key: "answers" | "respondents") => rounds.reduce((sum, r) => sum + r[key], 0);

/** Names a round within a course, such as "2025-LP3". Picked rounds go by it in the URL. */
const roundKey = ({ academicYear, periods }: EvaluationRound) => (periods ? `${academicYear}-${periods}` : String(academicYear));
/** The newest rounds, which the list shows until the reader asks for all of them. */
const MAX_COLLAPSED = 8;
/** The key of the rounds that count towards the rating, together. */
const RATED_ROUNDS = "all";

interface CourseSurveyProps {
  /** Newest first. */
  rounds: readonly ListedSurvey[];
  /** The key of the picked round, or of the rated ones together. The newest round when missing or unknown. */
  selected: string | undefined;
  onSelect: (key: string) => void;
}

/** What students answered in Chalmers course surveys: each round, and the rating and standard questions for the picked one. */
export function CourseSurvey({ rounds, selected, onSelect }: CourseSurveyProps) {
  const t = useMessages();
  const picked = rounds.filter((r) => (selected === RATED_ROUNDS ? r.isRated : roundKey(r) === selected));
  const shown = picked.length ? picked : rounds.slice(0, 1);

  return (
    <section>
      <SectionTitle>
        <MetricLabel metric="rating">{t.survey.title}</MetricLabel>
      </SectionTitle>
      {!shown.length ? (
        <p className="text-sm text-muted-foreground">{t.survey.none}</p>
      ) : (
        <>
          <SurveyTrend rounds={rounds} />
          <div className="grid gap-8 md:grid-cols-2 md:gap-10">
            <SurveyRounds rounds={rounds} shown={shown} onSelect={onSelect} />
            <SurveySummary rounds={shown} />
          </div>
        </>
      )}
    </section>
  );
}

/** The rating and the standard questions, pooled over `rounds`. */
function SurveySummary({ rounds }: { rounds: readonly ListedSurvey[] }) {
  const t = useMessages();
  const { format } = t;
  const evaluation = summarizeEvaluations(rounds);
  const years = rounds.map((r) => r.academicYear);
  const oldest = Math.min(...years);
  const newest = Math.max(...years);
  const isOneYear = oldest === newest;
  const title = isOneYear ? format.academicYear(newest) : `${format.academicYear(oldest)}–${format.academicYear(newest)}`;
  const detail = isOneYear
    ? rounds
        .map((r) => periodsLabel(r.periods))
        .filter(Boolean)
        .join(", ")
    : t.survey.rounds(rounds.length);
  // Over several rounds, the list beside the summary shows who examined which.
  const examiners = rounds.length === 1 ? rounds[0]!.examiners : [];
  const breakdown = OTHER_QUESTIONS.flatMap((question) => {
    const mean = questionMean(rounds, question);
    return mean === null ? [] : [{ question, mean, counts: pooledAnswerCounts(rounds, question) }];
  });

  return (
    <div className="flex flex-col gap-4 self-start rounded-lg border p-4">
      <div className="flex items-baseline justify-between gap-3 border-b pb-3">
        <div className="min-w-0">
          <h3 className="font-medium tabular-nums">
            {title} <span className="font-normal text-muted-foreground">{detail}</span>
          </h3>
          {examiners.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {t.course.examiner(examiners.length)}: <ExaminerNames names={examiners} linkClassName="hover:text-foreground" />
            </p>
          )}
        </div>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {t.survey.answered(sumOf(rounds, "answers"), sumOf(rounds, "respondents"))}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-semibold tabular-nums">{format.score(evaluation?.mean ?? null)}</span>
          <span className="text-lg text-muted-foreground">/ {ANSWER_SCALE.max}</span>
          <span className="ml-auto text-right text-xs text-muted-foreground tabular-nums">
            {t.survey.questions.overall.label}
            <br />
            {evaluation ? t.survey.answers(evaluation.answers) : t.survey.tooFewAnswers}
          </span>
        </div>
        {evaluation && (
          <>
            <DistributionMark frequencies={answerFrequencies(evaluation.overallAnswers)} {...ANSWER_SCALE} className="w-full" />
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>
                {ANSWER_SCALE.min} {t.survey.veryPoor}
              </span>
              <span>{t.medianAndSd(evaluation.median, evaluation.sd)}</span>
              <span>
                {ANSWER_SCALE.max} {t.survey.excellent}
              </span>
            </div>
          </>
        )}
      </div>
      <ul className="flex flex-col gap-1.5 border-t pt-4 text-sm">
        {breakdown.map(({ question, mean, counts }) => {
          // Workload sits separated at the bottom because its middle is best.
          const isWorkload = question === "workload";
          return (
            <li key={question} className={cn(QUESTION_GRID, isWorkload && "mt-1 border-t pt-2")}>
              <span className={isWorkload ? "flex flex-col" : "truncate"}>
                {t.survey.questions[question].label}
                {isWorkload && <span className="text-xs text-muted-foreground">{t.survey.workloadScale}</span>}
              </span>
              <span className="text-right tabular-nums">{format.score(mean)}</span>
              {counts && <DistributionMark frequencies={answerFrequencies(counts)} {...ANSWER_SCALE} className="w-full" />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const ROUND_GRID = "grid grid-cols-[minmax(0,1fr)_4rem_3.5rem] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_4rem_6rem_3.5rem]";

interface SurveyRoundsProps {
  /** Newest first. */
  rounds: readonly ListedSurvey[];
  /** The rounds the summary shows. */
  shown: readonly ListedSurvey[];
  onSelect: (key: string) => void;
}

/** The newest rounds, or all of them, then the rated ones together, whose score is the course's rating. Picking one shows it in the summary. */
function SurveyRounds({ rounds, shown, onSelect }: SurveyRoundsProps) {
  const t = useMessages();
  const [expanded, setExpanded] = useState(false);
  const rated = rounds.filter((r) => r.isRated);
  // One round is picked at a time, or all the rated ones.
  const isPooled = shown.length > 1;
  // An older round that the link picks shows too, after the newest ones.
  const listed = rounds.filter((round, index) => expanded || index < MAX_COLLAPSED || (!isPooled && shown.includes(round)));
  return (
    <div className="self-start">
      <div className={cn(ROUND_GRID, "border-b px-2 pb-2 text-xs text-muted-foreground")}>
        <span>{t.survey.columns.round}</span>
        <span className="text-right">{t.survey.columns.overall}</span>
        <span className="hidden text-right sm:block">{t.survey.columns.answers}</span>
        <span className="text-right">{t.survey.columns.minutes}</span>
      </div>
      <ul className="flex flex-col text-sm tabular-nums">
        {listed.map((round) => (
          <RoundRow
            key={roundKey(round)}
            label={t.format.academicYear(round.academicYear)}
            detail={periodsLabel(round.periods)}
            examiners={round.examiners}
            mean={round.means.overall ?? null}
            counts={round.answerCounts.overall ?? null}
            answers={round.answers}
            respondents={round.respondents}
            minutes={round.minutes}
            selected={!isPooled && shown.includes(round)}
            onSelect={() => onSelect(roundKey(round))}
          />
        ))}
        {rated.length > 1 && (
          <RoundRow
            label={t.survey.ratedRounds}
            mean={questionMean(rated, "overall")}
            counts={pooledAnswerCounts(rated, "overall")}
            answers={sumOf(rated, "answers")}
            respondents={sumOf(rated, "respondents")}
            minutes={null}
            selected={isPooled}
            onSelect={() => onSelect(RATED_ROUNDS)}
          />
        )}
      </ul>
      {rounds.length > listed.length && (
        <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => setExpanded(true)}>
          {t.survey.showAll(rounds.length)}
        </Button>
      )}
    </div>
  );
}

interface RoundRowProps {
  label: string;
  detail?: string;
  examiners?: readonly string[];
  mean: number | null;
  counts: readonly number[] | null;
  answers: number;
  respondents: number;
  minutes: string | null;
  selected: boolean;
  onSelect: () => void;
}

/**
 * The whole row picks the round. The overall cell and the minutes link sit above it with `relative z-10`.
 * A picked row gets a bar on its left edge and, beside the summary, an arrow pointing at it.
 */
function RoundRow({ label, detail, examiners = [], mean, counts, answers, respondents, minutes, selected, onSelect }: RoundRowProps) {
  const t = useMessages();
  const canHover = useCanHover();
  const { linkRef, onClick } = useRowLink<HTMLButtonElement>();
  return (
    <li
      onClick={onClick}
      className={cn(
        ROUND_GRID,
        "relative border-b px-2 py-2",
        selected ? "bg-muted shadow-[inset_2px_0_0_var(--color-foreground)]" : "hover:bg-muted/50",
      )}
    >
      {selected && (
        <ChevronRightIcon className="absolute top-1/2 -right-7 hidden size-4 -translate-y-1/2 text-muted-foreground md:block" aria-hidden />
      )}
      <button
        ref={linkRef}
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          "text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring",
          selected && "font-medium",
        )}
      >
        {label} {detail && <span className="font-normal text-muted-foreground">{detail}</span>}
        {examiners.length > 0 && (
          <span className="block text-xs font-normal text-muted-foreground">
            <span className="sr-only">{t.course.examiner(examiners.length)}: </span>
            {t.format.list(examiners)}
          </span>
        )}
      </button>
      {counts ? (
        <DistributionCell
          value={t.format.score(mean)}
          frequencies={answerFrequencies(counts)}
          scale={ANSWER_SCALE}
          label={t.survey.questions.overall.label}
          interactive={canHover}
        />
      ) : (
        <span className="text-right">{t.format.score(mean)}</span>
      )}
      <span className="hidden text-right text-muted-foreground sm:block">{t.of(t.format.count(answers), t.format.count(respondents))}</span>
      <span className="text-right">
        {minutes ? (
          <a
            href={minutes}
            target="_blank"
            rel="noreferrer"
            className="relative z-10 inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            PDF
            <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
        ) : (
          <span className="text-muted-foreground">–</span>
        )}
      </span>
    </li>
  );
}
