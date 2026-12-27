import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "cn";
import { GradeChip, GradeTally } from "@/components/grade";
import { GRADE_STYLE } from "@/components/grade-style";
import { GRADES, attemptsOf, passRateOf, type GradeCounts } from "@/domain/grades";
import type { Part } from "@/domain/course-stats";
import type { ExaminersByDay } from "@/domain/examiners";
import type { ExamPaper } from "@/domain/exam-papers";
import { layoutColumns, stackSegments, yearMarks } from "@/domain/timeline";
import { useBringIntoView } from "@/hooks/use-bring-into-view";
import { useElementSize } from "@/hooks/use-element-size";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { useScrollToX } from "@/hooks/use-scroll-to-x";
import { SittingDetails } from "./sitting-details";

/** The chart draws in real pixels, so the gaps below are exact at every width. */
const HEIGHT = 284;
/** The percentages stand outside the scrolling box, so they stay in view. */
const AXIS_WIDTH = 44;
const TOP = 8;
const BOTTOM = 30;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;
const GRID_SHARES = [0, 0.5, 1];
const GRADE_GAP = 1;
const EXAM_GAP = 2;
/** The mark under a column whose paper is available. */
const MARK_GAP = 4;
const MARK_HEIGHT = 3;
const MIN_COLUMN_WIDTH = 3;
/** On a touch screen every column is wide enough to hit, and the chart keeps room to widen the larger exams. */
const MIN_TOUCH_COLUMN_WIDTH = 10;
const TOUCH_SPARE_WIDTH = 300;
/** Below this width the chart scrolls sideways instead of squeezing columns. Courses with many exams scroll too. */
const MIN_CHART_WIDTH = 600;
/** A tick marks where a year starts, with the label to its right. */
const YEAR_TICK_HEIGHT = 16;
const YEAR_TICK_GAP = 4;
/** The label, the gap to its tick and some space before the next one. */
const YEAR_LABEL_WIDTH = 38;
/** Near an edge the tooltip anchors to that edge instead of centring on the column. */
const TOOLTIP_EDGE_SHARE = 0.2;

const y = (share: number) => Math.round(TOP + PLOT_HEIGHT * (1 - share));

interface ExamTimelineProps {
  part: Part;
  /** The papers of the part's exams. */
  papers: readonly ExamPaper[];
  /** Who examined the part's exams. */
  examiners: ExaminersByDay;
  /** The day of the picked sitting. A day without one picks none. */
  selected: string | undefined;
  onSelect: (date: string | undefined) => void;
}

/**
 * One column per sitting, oldest first. Width shows attempts, height splits them by grade, and a mark under a column says
 * that its paper is available. Picking a column shows its numbers and links below.
 */
export function ExamTimeline({ part, papers, examiners, selected, onSelect }: ExamTimelineProps) {
  // The tooltip lives outside the scrolling box, so it records the scroll offset it was opened at.
  const t = useMessages();
  const [hovered, setHovered] = useState<{ index: number; scrollLeft: number } | null>(null);
  const canHover = useCanHover();
  const { ref, width: viewportWidth } = useElementSize<HTMLDivElement>();

  const items = part.sittings.map((sitting) => ({ ...sitting, attempts: attemptsOf(sitting.grades) }));
  const minWidth = canHover ? MIN_COLUMN_WIDTH : MIN_TOUCH_COLUMN_WIDTH;
  const spareWidth = canHover ? 0 : TOUCH_SPARE_WIDTH;
  const width = Math.max(viewportWidth, MIN_CHART_WIDTH, items.length * (minWidth + EXAM_GAP) + spareWidth);
  // Edges are rounded to whole pixels so every gap renders sharp and equally wide.
  const columns = layoutColumns(items, { width, gap: EXAM_GAP, minWidth }).map((column) => {
    const x = Math.round(column.x);
    return { ...column, x, width: Math.round(column.x + column.width) - x };
  });
  const centerOf = (index: number) => columns[index]!.x + columns[index]!.width / 2;
  const years = yearMarks(columns, { width, labelWidth: YEAR_LABEL_WIDTH });
  const daysWithPaper = new Set(papers.map((paper) => paper.date));
  const grades = GRADES.filter((grade) => items.some((item) => item.grades[grade] > 0));
  const [first] = part.sittings;
  const last = part.sittings.at(-1);

  const selectedIndex = items.findIndex((item) => item.date === selected);
  const picked = items[selectedIndex];
  // The newest exams are at the right edge, which a phone does not have room for.
  const scrollToX = useScrollToX(ref, picked ? centerOf(selectedIndex) : width);
  const { ref: detailsRef, bringIntoView } = useBringIntoView<HTMLDivElement>(picked?.date);
  const select = (index: number) => {
    const { date } = items[index]!;
    bringIntoView(date);
    onSelect(date);
    scrollToX(centerOf(index));
  };
  const lastIndex = items.length - 1;
  const previousIndex = picked ? selectedIndex - 1 : lastIndex;
  const nextIndex = picked ? selectedIndex + 1 : lastIndex;
  const keyTargets: Record<string, number> = { ArrowLeft: previousIndex, ArrowRight: nextIndex, Home: 0, End: lastIndex };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") onSelect(undefined);
    const target = keyTargets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    if (items[target]) select(target);
  };

  // The picked sitting already shows its numbers below.
  const active = hovered && hovered.index !== selectedIndex && columns[hovered.index];
  const isDimmed = (index: number) => (hovered || picked) && index !== hovered?.index && index !== selectedIndex;
  // A finger cannot hover, and its tap picks the column.
  const hover = (index: number, { pointerType }: PointerEvent) =>
    pointerType === "mouse" && setHovered({ index, scrollLeft: ref.current?.scrollLeft ?? 0 });

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex">
        {active && (
          <SittingTooltip
            date={active.item.date}
            grades={active.item.grades}
            center={AXIS_WIDTH + centerOf(hovered.index) - hovered.scrollLeft}
            viewportWidth={AXIS_WIDTH + viewportWidth}
          />
        )}
        <svg width={AXIS_WIDTH} height={HEIGHT} className="shrink-0" aria-hidden>
          {GRID_SHARES.map((share) => (
            <text key={share} x={AXIS_WIDTH - 8} y={y(share) + 4} textAnchor="end" className="fill-muted-foreground text-xs">
              {t.format.percent(share)}
            </text>
          ))}
        </svg>
        <div ref={ref} className="min-w-0 flex-1 overflow-x-auto" onScroll={() => setHovered(null)}>
          <svg
            width={width}
            height={HEIGHT}
            viewBox={`0 0 ${width} ${HEIGHT}`}
            className="block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            role="slider"
            tabIndex={0}
            aria-label={first && last ? t.course.sittings(part.sittings.length, first.date, last.date) : undefined}
            aria-valuemin={1}
            aria-valuemax={items.length}
            aria-valuenow={(picked ? selectedIndex : lastIndex) + 1}
            aria-valuetext={picked && `${t.format.day(picked.date)}, ${t.course.passed(passRateOf(picked.grades))}`}
            onKeyDown={onKeyDown}
            onPointerLeave={() => setHovered(null)}
          >
            {GRID_SHARES.map((share) => (
              <line key={share} x1={0} x2={width} y1={y(share) + 0.5} y2={y(share) + 0.5} className="stroke-border" />
            ))}
            {columns.map((column, i) => (
              <g
                key={column.item.date}
                transform={`translate(${column.x} 0)`}
                onPointerEnter={(event) => hover(i, event)}
                onClick={() => (i === selectedIndex ? onSelect(undefined) : select(i))}
                className={cn("cursor-pointer transition-opacity", isDimmed(i) && "opacity-50")}
              >
                {stackSegments(column.item.grades).map((segment, index, segments) => {
                  const top = y(segment.end) + (index < segments.length - 1 ? GRADE_GAP : 0);
                  return (
                    <rect
                      key={segment.grade}
                      y={top}
                      width={column.width}
                      height={Math.max(0, y(segment.start) - top)}
                      className={GRADE_STYLE[segment.grade].fill}
                    />
                  );
                })}
                {daysWithPaper.has(column.item.date) && (
                  <rect y={y(0) + MARK_GAP} width={column.width} height={MARK_HEIGHT} className="fill-foreground" />
                )}
                <rect width={column.width + EXAM_GAP} height={HEIGHT} fill="transparent" />
              </g>
            ))}
            {years.map(({ year, x, labelX }) => (
              <g key={year} className="pointer-events-none">
                <line x1={x + 0.5} x2={x + 0.5} y1={HEIGHT - 2 - YEAR_TICK_HEIGHT} y2={HEIGHT - 2} className="stroke-muted-foreground/50" />
                {labelX !== null && (
                  <text x={labelX + YEAR_TICK_GAP} y={HEIGHT - 6} className="fill-muted-foreground text-xs">
                    {year}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground" style={{ paddingLeft: AXIS_WIDTH }}>
        <span className="flex gap-0.5" aria-hidden>
          {grades.map((grade) => (
            <GradeChip key={grade} grade={grade} />
          ))}
        </span>
        {items.some((item) => daysWithPaper.has(item.date)) && (
          <p className="flex items-center gap-2">
            <span className="w-4 shrink-0 bg-foreground" style={{ height: MARK_HEIGHT }} aria-hidden />
            {t.papers.mark}
          </p>
        )}
      </div>
      {picked && (
        <SittingDetails
          ref={detailsRef}
          sitting={picked}
          papers={papers.filter((paper) => paper.date === picked.date)}
          examiners={examiners[picked.date] ?? []}
          expectsPaper={papers.length > 0}
          onPrevious={items[previousIndex] && (() => select(previousIndex))}
          onNext={items[nextIndex] && (() => select(nextIndex))}
          onClose={() => onSelect(undefined)}
        />
      )}
    </div>
  );
}

interface SittingTooltipProps {
  date: string;
  grades: GradeCounts;
  /** Column centre relative to the visible part of the chart. */
  center: number;
  viewportWidth: number;
}

function SittingTooltip({ date, grades, center, viewportWidth }: SittingTooltipProps) {
  const t = useMessages();
  const share = viewportWidth ? center / viewportWidth : 0;
  const align = share < TOOLTIP_EDGE_SHARE ? "translate-x-0" : share > 1 - TOOLTIP_EDGE_SHARE ? "-translate-x-full" : "-translate-x-1/2";
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-full z-30 mb-2 rounded-md border bg-popover px-3 py-2 text-sm whitespace-nowrap text-popover-foreground shadow-md",
        align,
      )}
      style={{ left: center }}
    >
      <div className="font-medium">{t.format.day(date)}</div>
      <div className="text-muted-foreground tabular-nums">
        {t.course.passed(passRateOf(grades))} · {t.attempts(attemptsOf(grades))}
      </div>
      <GradeTally grades={grades} className="mt-2 flex-nowrap" />
    </div>
  );
}
