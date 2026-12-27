import { cn } from "cn";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { curvePoints, type PaperKind } from "@/domain/wrapped-exam";
import { dipsOf, WRAPPED_YEAR, type CurvePoint } from "@/domain/wrapped";
import { useElementSize } from "@/hooks/use-element-size";
import { useMessages } from "@/hooks/use-messages";
import { Comment, QuestionSheet, type Turn } from "./question-sheet";
import { useDrag } from "./use-drag";
import { writeAt } from "./write-at";

/** Pass rates the paper has room for. A square is 5 percentage points tall. */
const LOWEST = 0.5;
const HIGHEST = 1;
const SQUARE_RATE = 0.05;
const ROWS = Math.round((HIGHEST - LOWEST) / SQUARE_RATE);
const LABELLED_RATES = [0.5, 0.75, 1];
const LEFT = 44;
const RIGHT = 14;
const TOP = 10;
const BOTTOM = 26;
const TALLEST_SQUARE = 24;
/** Years get a label this far apart. */
const YEAR_LABEL_STEP = 5;
const KEY_STEP = 0.01;
/** How long the red pen takes to draw what happened. */
const TRUTH_SECONDS = 1.4;

const clampRate = (rate: number) => Math.min(Math.max(rate, LOWEST), HIGHEST);

interface CurveQuestionProps {
  /** The rate at each point drawn so far, always from the first one on. */
  turn: Turn<number[]>;
  curve: readonly CurvePoint[];
  /** The last day with results. */
  through: string;
  paper: PaperKind;
}

/** Squared paper with the first point given. The visitor draws the rest, and the red pen draws what happened. */
export function CurveQuestion({ turn, curve, through, paper }: CurveQuestionProps) {
  const t = useMessages();
  const { ref, width } = useElementSize<HTMLDivElement>();
  const words = t.wrapped.curve;
  const marked = turn.earned !== null;
  const byYear = paper === "regular";
  const first = curve[0]!;
  const last = curve.length - 1;
  const drawn = turn.answer ?? [first.passRate];
  /** The point last drawn, or looked at once the answer is handed in. */
  const [current, setCurrent] = useState(Math.min(drawn.length - 1, last));
  const lastTouched = useRef(current);
  const plotWidth = Math.max(width - LEFT - RIGHT, 0);
  const square = { width: plotWidth / last, height: Math.min(plotWidth / ROWS, TALLEST_SQUARE) };
  const height = TOP + ROWS * square.height + BOTTOM;
  const x = (i: number) => LEFT + i * square.width;
  const y = (rate: number) => TOP + ((HIGHEST - rate) / SQUARE_RATE) * square.height;
  const lineOf = (rates: readonly number[]) => rates.map((rate, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(rate).toFixed(1)}`).join("");
  const [throughYear, throughMonth] = through.split("-");
  /** The year so far is no full year like the others, so it says how far it goes. */
  const nameOf = ({ at }: CurvePoint) => {
    if (!byYear) return t.format.monthInYear(at);
    return at === throughYear && throughMonth !== "12" ? words.yearSoFar(at, through) : at;
  };

  /** Draws a straight line from point `from`, or from the last point drawn when that comes before it, to `rate` at `to`. */
  const drawTo = (from: number, to: number, rate: number) => {
    turn.onAnswer((answer) => {
      const points = answer ?? [first.passRate];
      const start = Math.min(from, points.length - 1);
      const startRate = points[start]!;
      const next = [...points];
      const step = to < start ? -1 : 1;
      for (let i = start; i !== to + step; i += step) {
        // The first point is given.
        if (i > 0) next[i] = i === to ? rate : startRate + ((rate - startRate) * (i - start)) / (to - start);
      }
      return next;
    });
    setCurrent(to);
  };

  const pointAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const i = Math.round((event.clientX - box.left - LEFT) / square.width);
    const rate = HIGHEST - ((event.clientY - box.top - TOP) / square.height) * SQUARE_RATE;
    return { i: Math.min(Math.max(i, 0), last), rate: clampRate(rate) };
  };
  const touch = (event: PointerEvent<HTMLElement>, isStart: boolean) => {
    const { i, rate } = pointAt(event);
    if (marked) return setCurrent(i);
    drawTo(isStart ? i : lastTouched.current, i, rate);
    lastTouched.current = i;
  };
  const drag = useDrag(touch);

  const onKeyDown = (event: KeyboardEvent) => {
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: last }[event.key];
    const up = { ArrowUp: KEY_STEP, ArrowDown: -KEY_STEP }[event.key];
    if (target === undefined && up === undefined) return;
    event.preventDefault();
    const to = Math.min(Math.max(target ?? current, 0), last);
    if (marked || to < drawn.length) setCurrent(to);
    // Going right past the end draws on at the same height.
    else drawTo(current, to, drawn[current]!);
    if (up !== undefined && !marked && to > 0) drawTo(to, to, clampRate((drawn[to] ?? first.passRate) + up));
  };

  const rates = curve.map(({ passRate }) => passRate);
  const [low, high] = [Math.min(...rates), Math.max(...rates)];
  const best = curve.find(({ passRate }) => passRate === high)!;
  const { dips, areReExams } = dipsOf(curve);
  const title = byYear ? words.years(first.at) : words.months(WRAPPED_YEAR);
  const point = curve[current]!;
  const isLabelled = (i: number) => !byYear || i % YEAR_LABEL_STEP === 0 || i === last;

  return (
    <QuestionSheet
      turn={turn}
      title={title}
      prompt={byYear ? words.askYears(first.at, first.passRate) : words.askMonths(first.at, first.passRate)}
      answer={drawn.length === 1 ? undefined : `${nameOf(point)}: ${t.format.percent(drawn[current] ?? null)}`}
      onSubmit={drawn.length <= last ? null : () => turn.onHandIn(curvePoints(drawn, curve))}
      correction={
        <>
          <Comment>
            {byYear
              ? words.yearsAnswer(low, high, best.at)
              : words.monthsAnswer(
                  dips.map(({ at, passRate }) => ({ at, rate: passRate })),
                  areReExams,
                )}
          </Comment>
          <p className="text-sm text-muted-foreground tabular-nums first-letter:uppercase">
            {words.point(nameOf(point), point.passRate, drawn[current] ?? first.passRate)}
          </p>
        </>
      }
    >
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label={title}
        aria-orientation="vertical"
        aria-valuemin={LOWEST * 100}
        aria-valuemax={HIGHEST * 100}
        aria-valuenow={Math.round((drawn[current] ?? first.passRate) * 100)}
        aria-valuetext={
          marked
            ? words.point(nameOf(point), point.passRate, drawn[current] ?? first.passRate)
            : `${nameOf(point)}: ${t.format.percent(drawn[current] ?? null)}`
        }
        onKeyDown={onKeyDown}
        {...drag}
        className={cn(
          "-mx-1 touch-pan-y outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-ring",
          !marked && "cursor-crosshair",
        )}
      >
        <svg aria-hidden width={width} height={height} className="block overflow-visible">
          <g className="stroke-(--paper-line)">
            {curve.map(({ at }, i) => (
              <line key={at} x1={x(i)} x2={x(i)} y1={TOP} y2={TOP + ROWS * square.height} />
            ))}
            {Array.from({ length: ROWS + 1 }, (_, row) => (
              <line key={row} x1={LEFT} x2={x(last)} y1={TOP + row * square.height} y2={TOP + row * square.height} />
            ))}
          </g>
          <g className="fill-muted-foreground text-xs tabular-nums">
            {LABELLED_RATES.map((rate) => (
              <text key={rate} x={LEFT - 6} y={y(rate)} textAnchor="end" dominantBaseline="central">
                {t.format.percent(rate)}
              </text>
            ))}
            {curve.map(
              (p, i) =>
                isLabelled(i) && (
                  <text key={p.at} x={x(i)} y={height - 8} textAnchor="middle" className="capitalize">
                    {byYear ? p.at : nameOf(p).slice(0, 3)}
                  </text>
                ),
            )}
          </g>
          {marked && <line x1={x(current)} x2={x(current)} y1={TOP} y2={TOP + ROWS * square.height} className="stroke-ring" />}
          <path d={lineOf(drawn)} fill="none" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="stroke-(--ink)" />
          {!marked && <circle cx={x(drawn.length - 1)} cy={y(drawn.at(-1)!)} r={5} className="fill-(--ink)" />}
          {marked && (
            <g className="text-(--pen)">
              <path d={lineOf(rates)} pathLength={1} strokeWidth={3} className="wrapped-stroke" style={writeAt(0, TRUTH_SECONDS)} />
            </g>
          )}
          <circle cx={x(0)} cy={y(first.passRate)} r={4} className="fill-foreground" />
        </svg>
      </div>
    </QuestionSheet>
  );
}
