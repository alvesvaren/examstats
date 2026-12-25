import type { ReactNode } from "react";
import { cn } from "cn";
import { GradeBar, GradeTally } from "@/components/grade";
import { Tip } from "@/components/ui/overlays";
import { ANSWER_SCALE, answerFrequencies, meanAnswer, type Question, type TrendPoint } from "@/domain/evaluation";
import { gradeSpreadOf, passRateOf, type GradeCounts } from "@/domain/grades";
import { spreadOf, type Frequencies } from "@/domain/spread";
import { useMessages } from "@/hooks/use-preferences";
import { distributionMark } from "@/lib/distribution-mark";

/**
 * A fixed-width track filled up to `value`, so bars compare at a glance. The fill grows with the square root of
 * `value`, so small courses stay visible next to large ones.
 */
export function SizeBar({ value, max, className }: { value: number; max: number; className?: string }) {
  return (
    <span className={cn("flex h-2 w-16 rounded-sm bg-foreground/10", className)}>
      <span className="rounded-sm bg-foreground/40" style={{ width: `${max ? Math.sqrt(value / max) * 100 : 0}%` }} />
    </span>
  );
}

const SPARK_WIDTH = 46;
const SPARK_HEIGHT = 24;
const SPARK_PAD = 3;

/** Rating per academic year on the fixed scale of the survey answers, so rows compare. */
function Sparkline({ trend, className }: { trend: readonly TrendPoint[]; className?: string }) {
  const x = (i: number) => SPARK_PAD + ((SPARK_WIDTH - 2 * SPARK_PAD) * i) / (trend.length - 1);
  const y = (rating: number) =>
    SPARK_PAD + (SPARK_HEIGHT - 2 * SPARK_PAD) * ((ANSWER_SCALE.max - rating) / (ANSWER_SCALE.max - ANSWER_SCALE.min));
  const path = trend.map(([, rating], i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(rating).toFixed(1)}`).join("");
  const last = trend.at(-1);
  return (
    <svg
      width={SPARK_WIDTH}
      height={SPARK_HEIGHT}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      className={cn("text-muted-foreground", className)}
      aria-hidden
    >
      <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
      {last && <circle cx={x(trend.length - 1)} cy={y(last[1])} r={2.5} className="fill-foreground" />}
    </svg>
  );
}

/**
 * How answers spread over a small scale. Each value's slot is darker the larger its share, blending into its
 * neighbours, so an even spread stays light and a clear favourite stands out. A tick marks the median.
 */
export function DistributionMark({
  frequencies,
  min,
  max,
  className,
}: {
  frequencies: Frequencies;
  min: number;
  max: number;
  className?: string;
}) {
  const { stops, median } = distributionMark(frequencies, min, max);
  const gradient = stops.map(({ at, shade }) => `color-mix(in oklab, var(--foreground) ${shade * 100}%, transparent) ${at}%`);
  return (
    <span className={cn("relative h-2 w-12 rounded-sm bg-foreground/10", className)} aria-hidden>
      <span className="absolute inset-0 rounded-sm" style={{ backgroundImage: `linear-gradient(to right, ${gradient.join(", ")})` }} />
      {median !== null && (
        <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${median}%` }} />
      )}
    </span>
  );
}

interface CellProps {
  muted?: boolean;
  /** False on touch screens, where a tooltip inside a row link would swallow taps. */
  interactive?: boolean;
}

/** Takes the place of a stacked cell as wide as `className` makes it, so dashes line up with values in the same column. */
const emptyCell = (className: string) => <span className={cn("ml-auto text-center text-muted-foreground", className)}>–</span>;

/** A value centred above a mark, right-aligned for table columns. */
export function StackedCell({
  value,
  children,
  tooltip,
  className,
  interactive = true,
}: {
  value: ReactNode;
  children?: ReactNode;
  tooltip?: ReactNode;
  className: string;
  interactive?: boolean;
}) {
  const active = Boolean(tooltip && interactive);
  return (
    // Above the row link when hovering, so tooltips show. `useRowLink` passes clicks on.
    <Tip content={tooltip} disabled={!active} className="flex-col items-start gap-1.5 tabular-nums">
      <span className={cn("ml-auto flex flex-col items-center gap-1.5 tabular-nums", active && "relative z-10", className)}>
        <span className="leading-none">{value}</span>
        {children}
      </span>
    </Tip>
  );
}

/** Pass rate above the grade bar it comes from. Shared by the course list and the course page. */
export function PassRateCell({ grades, muted, interactive }: CellProps & { grades: GradeCounts }) {
  const t = useMessages();
  return (
    <StackedCell
      value={t.format.percent(passRateOf(grades))}
      tooltip={
        <>
          {t.metrics.recent}
          <GradeTally grades={grades} />
        </>
      }
      interactive={interactive}
      className="w-16"
    >
      <GradeBar grades={grades} interactive={false} className={muted ? "opacity-50" : undefined} />
    </StackedCell>
  );
}

/** Average grade on its own. The pass rate bar beside it already shows how the grades spread. */
export function AverageGradeCell({ grades, interactive }: Pick<CellProps, "interactive"> & { grades: GradeCounts }) {
  const t = useMessages();
  const spread = gradeSpreadOf(grades);
  if (!spread) return emptyCell("w-12");
  return (
    <StackedCell
      value={t.format.grade(spread.mean)}
      tooltip={
        <>
          {t.metrics.recent}
          <span>{t.spread(spread)}</span>
        </>
      }
      interactive={interactive}
      className="w-12"
    />
  );
}

/** The mean answer to a course survey question above how the answers spread. The overall impression is the rating. */
export function SurveyCell({
  question,
  answers,
  value,
  label,
  muted,
  interactive,
}: CellProps & {
  question: Question;
  answers: readonly number[] | null | undefined;
  value?: string;
  label?: string;
}) {
  const t = useMessages();
  if (!answers) return emptyCell("w-12");
  const frequencies = answerFrequencies(answers);
  const spread = spreadOf(frequencies);
  return (
    <StackedCell
      value={value ?? t.format.score(meanAnswer(answers))}
      tooltip={
        <>
          {label ?? t.survey.window(question)}
          {spread && <span>{t.spread(spread)}</span>}
        </>
      }
      interactive={interactive}
      className="w-12"
    >
      <DistributionMark frequencies={frequencies} {...ANSWER_SCALE} className={muted ? "opacity-50" : undefined} />
    </StackedCell>
  );
}

/** The change of a course's rating beside its rating per academic year. */
export function TrendCell({ trend, delta, muted, interactive = true }: CellProps & { trend: readonly TrendPoint[]; delta: number | null }) {
  const t = useMessages();
  const [first] = trend;
  const last = trend.at(-1);
  if (!first || !last || delta === null) return emptyCell("w-22");
  return (
    <Tip
      disabled={!interactive}
      className="flex-col items-start gap-1.5 tabular-nums"
      content={
        <>
          {t.metrics.trend(first, last)}
          <span>{t.metrics.change(delta)}</span>
        </>
      }
    >
      <span className={cn("ml-auto flex w-22 items-center justify-end gap-1.5 tabular-nums", interactive && "relative z-10")}>
        <span>{t.format.change(delta)}</span>
        <Sparkline trend={trend} className={muted ? "opacity-50" : undefined} />
      </span>
    </Tip>
  );
}
