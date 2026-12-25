import { ChevronRightIcon, ExternalLinkIcon } from "lucide-react";
import { cn } from "cn";
import { DistributionMark, SurveyCell } from "@/components/course-cells";
import { MetricLabel } from "@/components/metric-label";
import {
  ANSWER_SCALE,
  OTHER_QUESTIONS,
  answerFrequencies,
  pooledAnswerCounts,
  questionMean,
  summarizeEvaluations,
  type EvaluationRound,
} from "@/domain/evaluation";
import { useCanHover, useRowLink } from "@/hooks/use-dom";
import { useMessages } from "@/hooks/use-preferences";
import { SectionTitle } from "./course-sections";

const QUESTION_GRID = "grid grid-cols-[minmax(0,1fr)_2rem_5rem] items-center gap-x-3";
const ROUND_GRID = "grid grid-cols-[minmax(0,1fr)_4rem_3.5rem] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_4rem_6rem_3.5rem]";
const periodsLabel = (periods: string | null) => periods?.replace("-", "–") ?? "";
const sumOf = (rounds: readonly EvaluationRound[], key: "answers" | "respondents") => rounds.reduce((sum, r) => sum + r[key], 0);
const roundKey = ({ academicYear, periods }: EvaluationRound) => (periods ? `${academicYear}-${periods}` : String(academicYear));

export const ALL_ROUNDS = "all";
export const SURVEY_ID = "survey";

/** What students answered in Chalmers course surveys: each round, and the rating and standard questions for the picked one. */
export function CourseSurvey({
  rounds,
  selected,
  onSelect,
  fetchedAt,
}: {
  rounds: readonly EvaluationRound[];
  selected: string | undefined;
  onSelect: (key: string) => void;
  fetchedAt: string;
}) {
  const t = useMessages();
  const picked = selected === ALL_ROUNDS ? rounds : rounds.filter((r) => roundKey(r) === selected);
  const shown = picked.length ? picked : rounds.slice(0, 1);

  return (
    <section id={SURVEY_ID} className="scroll-mt-6">
      <SectionTitle>
        <MetricLabel metric="rating">{t.survey.title}</MetricLabel>
      </SectionTitle>
      {!shown.length ? (
        <>
          <p className="text-sm text-muted-foreground">{t.survey.none}</p>
          <SurveySource fetchedAt={fetchedAt} />
        </>
      ) : (
        <div className="grid gap-8 md:grid-cols-2 md:gap-10">
          <SurveyRounds rounds={rounds} shown={shown} onSelect={onSelect} fetchedAt={fetchedAt} />
          <SurveySummary rounds={shown} />
        </div>
      )}
    </section>
  );
}

function SurveySource({ fetchedAt }: { fetchedAt: string }) {
  const t = useMessages();
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      {t.survey.sourceBefore}
      <a href={t.chalmers.surveys} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">
        {t.layout.surveys}
      </a>
      {t.survey.sourceAfter(t.format.day(fetchedAt))}
    </p>
  );
}

function SurveySummary({ rounds }: { rounds: readonly EvaluationRound[] }) {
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
  const questions = OTHER_QUESTIONS.flatMap((question) => {
    const mean = questionMean(rounds, question);
    return mean === null ? [] : [{ question, mean, counts: pooledAnswerCounts(rounds, question) }];
  });

  return (
    <div className="flex flex-col gap-4 self-start rounded-lg border p-4">
      <div className="flex items-baseline justify-between gap-3 border-b pb-3">
        <h3 className="font-medium tabular-nums">
          {title} <span className="font-normal text-muted-foreground">{detail}</span>
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">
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
        {questions.map(({ question, mean, counts }) => (
          <li key={question} className={cn(QUESTION_GRID, question === "workload" && "mt-1 border-t pt-2")}>
            {question === "workload" ? (
              <span className="flex flex-col">
                {t.survey.questions.workload.label}
                <span className="text-xs text-muted-foreground">{t.survey.workloadScale}</span>
              </span>
            ) : (
              <span className="truncate">{t.survey.questions[question].label}</span>
            )}
            <span className="text-right tabular-nums">{format.score(mean)}</span>
            {counts && <DistributionMark frequencies={answerFrequencies(counts)} {...ANSWER_SCALE} className="w-full" />}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface RoundRowData {
  key: string;
  label: string;
  detail?: string;
  mean: number | null;
  counts: readonly number[] | null;
  answers: number;
  respondents: number;
  minutes: string | null;
  selected: boolean;
}

function SurveyRounds({
  rounds,
  shown,
  onSelect,
  fetchedAt,
}: {
  rounds: readonly EvaluationRound[];
  shown: readonly EvaluationRound[];
  onSelect: (key: string) => void;
  fetchedAt: string;
}) {
  const t = useMessages();
  const isAll = rounds.length > 1 && shown.length === rounds.length;
  const rows: RoundRowData[] = [
    ...rounds.map((r) => ({
      key: roundKey(r),
      label: t.format.academicYear(r.academicYear),
      detail: periodsLabel(r.periods),
      mean: r.means.overall ?? null,
      counts: r.answerCounts.overall ?? null,
      answers: r.answers,
      respondents: r.respondents,
      minutes: r.minutes,
      selected: !isAll && shown.includes(r),
    })),
    ...(rounds.length > 1
      ? [
          {
            key: ALL_ROUNDS,
            label: t.survey.allRounds,
            mean: questionMean(rounds, "overall"),
            counts: pooledAnswerCounts(rounds, "overall"),
            answers: sumOf(rounds, "answers"),
            respondents: sumOf(rounds, "respondents"),
            minutes: null,
            selected: isAll,
          },
        ]
      : []),
  ];

  return (
    <div className="self-start">
      <div className={cn(ROUND_GRID, "border-b px-2 pb-2 text-xs text-muted-foreground")}>
        <span>{t.survey.columns.round}</span>
        <span className="text-right">{t.survey.columns.overall}</span>
        <span className="hidden text-right sm:block">{t.survey.columns.answers}</span>
        <span className="text-right">{t.survey.columns.minutes}</span>
      </div>
      <ul className="flex flex-col text-sm tabular-nums">
        {rows.map((row) => (
          <RoundRow key={row.key} row={row} onSelect={() => onSelect(row.key)} />
        ))}
      </ul>
      <SurveySource fetchedAt={fetchedAt} />
    </div>
  );
}

/** The whole row picks the round. The overall cell and the minutes link sit above it with `relative z-10`. */
function RoundRow({ row, onSelect }: { row: RoundRowData; onSelect: () => void }) {
  const t = useMessages();
  const canHover = useCanHover();
  const { linkRef, onClick } = useRowLink<HTMLButtonElement>();
  const { label, detail, mean, counts, answers, respondents, minutes, selected } = row;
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
      </button>
      {counts ? (
        <SurveyCell
          question="overall"
          answers={counts}
          value={t.format.score(mean)}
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
