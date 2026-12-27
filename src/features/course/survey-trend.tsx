import { useState, type PointerEvent } from "react";
import { ANSWER_SCALE, ratingTrend, yearRuns, type EvaluationRound } from "@/domain/evaluation";
import { useElementSize } from "@/hooks/use-element-size";
import { useMessages } from "@/hooks/use-messages";
import { ChartTooltip } from "./chart-tooltip";

/** The chart draws in real pixels, so its text keeps its size at every width. */
const HEIGHT = 168;
const TOP = 10;
const BOTTOM = 28;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;
const AXIS_WIDTH = 24;
/** Fewer years than this say nothing that the list of rounds does not. */
const MIN_YEARS = 3;
/** Keeps a course with few years from spreading over the whole page. */
const MAX_YEAR_WIDTH = 96;
/** A label such as "2014/15" and some space before the next one. */
const YEAR_LABEL_WIDTH = 56;
/** A label at the right edge moves in by as much as it would stick out. */
const HALF_YEAR_LABEL = 24;
const DOT_RADIUS = 4;
/** The space between a dot and the value above it. */
const VALUE_GAP = 10;
const RATINGS = Array.from({ length: ANSWER_SCALE.max - ANSWER_SCALE.min + 1 }, (_, i) => ANSWER_SCALE.min + i);

const y = (rating: number) => TOP + (PLOT_HEIGHT * (ANSWER_SCALE.max - rating)) / (ANSWER_SCALE.max - ANSWER_SCALE.min);

/**
 * The rating of every academic year with enough answers, on the fixed scale of the survey answers. The line breaks where
 * a year has none. The list of rounds below has the same numbers, so the chart itself takes no focus.
 */
export function SurveyTrend({ rounds }: { rounds: readonly EvaluationRound[] }) {
  const t = useMessages();
  const { ref, width } = useElementSize<HTMLDivElement>();
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const trend = ratingTrend(rounds);
  const [first] = trend;
  const last = trend.at(-1);
  if (!first || !last || trend.length < MIN_YEARS) return null;

  const [firstYear] = first;
  const [lastYear, lastRating] = last;
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  const yearWidth = Math.min(MAX_YEAR_WIDTH, Math.max(0, width - AXIS_WIDTH) / years.length);
  const chartWidth = AXIS_WIDTH + yearWidth * years.length;
  const x = (year: number) => AXIS_WIDTH + yearWidth * (year - firstYear + 0.5);
  // The last year always has its label, and the others as far as they fit.
  const labelStep = Math.ceil(YEAR_LABEL_WIDTH / Math.max(1, yearWidth));
  const labelled = years.filter((year) => (lastYear - year) % labelStep === 0);

  const hovered = trend.find(([year]) => year === hoveredYear);
  const answersIn = (year: number) => rounds.reduce((sum, r) => sum + (r.academicYear === year ? r.answers : 0), 0);
  const hoverNearest = ({ clientX, currentTarget }: PointerEvent<SVGSVGElement>) => {
    const pointerX = clientX - currentTarget.getBoundingClientRect().left;
    const distance = (year: number) => Math.abs(x(year) - pointerX);
    const [nearest] = trend.toSorted(([a], [b]) => distance(a) - distance(b));
    setHoveredYear(nearest?.[0] ?? null);
  };

  return (
    <figure className="mb-6">
      <figcaption className="mb-2 text-sm text-muted-foreground">{t.survey.trend}</figcaption>
      <div ref={ref} className="relative">
        {hovered && (
          <ChartTooltip title={t.format.academicYear(hovered[0])} center={x(hovered[0])} viewportWidth={width}>
            <div className="text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">{t.format.score(hovered[1])}</span> · {t.survey.answers(answersIn(hovered[0]))}
            </div>
          </ChartTooltip>
        )}
        <svg
          width={chartWidth}
          height={HEIGHT}
          className="block touch-pan-y text-xs"
          role="img"
          aria-label={t.survey.trendSummary(first, last)}
          onPointerMove={hoverNearest}
          onPointerDown={hoverNearest}
          onPointerLeave={() => setHoveredYear(null)}
        >
          {RATINGS.map((rating) => (
            <g key={rating}>
              <text x={AXIS_WIDTH - 12} y={y(rating) + 4} textAnchor="end" className="fill-muted-foreground">
                {rating}
              </text>
              <line x1={AXIS_WIDTH} x2={chartWidth} y1={y(rating)} y2={y(rating)} className="stroke-border" />
            </g>
          ))}
          {labelled.map((year) => (
            <text
              key={year}
              x={Math.min(x(year), chartWidth - HALF_YEAR_LABEL)}
              y={HEIGHT - 6}
              textAnchor="middle"
              className="fill-muted-foreground tabular-nums"
            >
              {t.format.academicYear(year)}
            </text>
          ))}
          {hovered && <line x1={x(hovered[0])} x2={x(hovered[0])} y1={TOP} y2={TOP + PLOT_HEIGHT} className="stroke-muted-foreground/50" />}
          {yearRuns(trend).map((run) => (
            <polyline
              key={run[0]![0]}
              points={run.map(([year, rating]) => `${x(year)},${y(rating)}`).join(" ")}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              className="stroke-muted-foreground"
            />
          ))}
          {trend.map(([year, rating]) => (
            <circle key={year} cx={x(year)} cy={y(rating)} r={DOT_RADIUS} strokeWidth={2} className="fill-foreground stroke-background" />
          ))}
          <text x={x(lastYear)} y={y(lastRating) - VALUE_GAP} textAnchor="middle" className="fill-foreground font-medium tabular-nums">
            {t.format.score(lastRating)}
          </text>
        </svg>
      </div>
    </figure>
  );
}
