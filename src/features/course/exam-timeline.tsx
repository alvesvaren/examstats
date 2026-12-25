import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "cn";
import { GradeTally } from "@/components/grade";
import { Button } from "@/components/ui/primitives";
import type { Part } from "@/domain/course-stats";
import type { ExamPaper } from "@/domain/exam-papers";
import { attemptsOf, passRateOf, type Grade, type GradeCounts } from "@/domain/grades";
import { layoutColumns, stackSegments, yearMarks } from "@/domain/timeline";
import { useCanHover, useElementSize } from "@/hooks/use-dom";
import { useMessages } from "@/hooks/use-preferences";
import { PaperLinks } from "./exam-papers";

/** The chart draws in real pixels, so gaps are exact at every width. */
const CHART = {
  height: 284,
  axisWidth: 44,
  top: 8,
  bottom: 30,
  gradeGap: 1,
  examGap: 2,
  markGap: 4,
  markHeight: 3,
  minCol: 3,
  minTouchCol: 10,
  touchSpare: 300,
  minWidth: 600,
  yearTick: 16,
  yearGap: 4,
  yearLabel: 38,
  tooltipEdge: 0.2,
};
const GRID_SHARES = [0, 0.5, 1];
/** Literal class names per grade so Tailwind emits them. */
const GRADE_FILL: Record<Grade, string> = {
  U: "fill-grade-u",
  "3": "fill-grade-3",
  "4": "fill-grade-4",
  "5": "fill-grade-5",
  G: "fill-grade-g",
  VG: "fill-grade-vg",
  TG: "fill-grade-tg",
};
const y = (share: number) => Math.round(CHART.top + (CHART.height - CHART.top - CHART.bottom) * (1 - share));

function showX(box: HTMLElement | null, x: number) {
  if (!box) return;
  if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth) box.scrollLeft = x - box.clientWidth / 2;
}

/**
 * One column per sitting, oldest first. Width shows attempts, height splits them by grade, and a mark under a column
 * says that its paper is available. Picking a column shows its numbers and links below.
 */
export function ExamTimeline({
  part,
  papers,
  selected,
  onSelect,
}: {
  part: Part;
  papers: readonly ExamPaper[];
  selected: string | undefined;
  onSelect: (date: string | undefined) => void;
}) {
  const t = useMessages();
  const [hovered, setHovered] = useState<{ index: number; scrollLeft: number } | null>(null);
  const canHover = useCanHover();
  const { ref, width: viewportWidth } = useElementSize<HTMLDivElement>();

  const items = part.sittings.map((sitting) => ({ ...sitting, attempts: attemptsOf(sitting.grades) }));
  const minWidth = canHover ? CHART.minCol : CHART.minTouchCol;
  const width = Math.max(viewportWidth, CHART.minWidth, items.length * (minWidth + CHART.examGap) + (canHover ? 0 : CHART.touchSpare));
  // Edges are rounded to whole pixels so every gap renders sharp and equally wide.
  const columns = layoutColumns(items, { width, gap: CHART.examGap, minWidth }).map((column) => {
    const x = Math.round(column.x);
    return { ...column, x, width: Math.round(column.x + column.width) - x };
  });
  const centerOf = (index: number) => columns[index]!.x + columns[index]!.width / 2;
  const years = yearMarks(columns, { width, labelWidth: CHART.yearLabel });
  const daysWithPaper = new Set(papers.map((paper) => paper.date));
  const [first] = part.sittings;
  const last = part.sittings.at(-1);

  const selectedIndex = items.findIndex((item) => item.date === selected);
  const picked = items[selectedIndex];
  const [initialX] = useState(() => (picked ? centerOf(selectedIndex) : width));
  useLayoutEffect(() => showX(ref.current, initialX), [ref, initialX]);

  // Scrolls the details bar into view only after an interactive selection, not when opening a shared link.
  const detailsRef = useRef<HTMLDivElement>(null);
  const scrollTarget = useRef<string>(undefined);
  useEffect(() => {
    if (!picked?.date || scrollTarget.current !== picked.date) return;
    scrollTarget.current = undefined;
    detailsRef.current?.scrollIntoView({ block: "nearest" });
  }, [picked?.date]);

  const select = (index: number) => {
    const { date } = items[index]!;
    scrollTarget.current = date;
    onSelect(date);
    showX(ref.current, centerOf(index));
  };

  const lastIndex = items.length - 1;
  const previousIndex = picked ? selectedIndex - 1 : lastIndex;
  const nextIndex = picked ? selectedIndex + 1 : lastIndex;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") onSelect(undefined);
    const target = { ArrowLeft: previousIndex, ArrowRight: nextIndex, Home: 0, End: lastIndex }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    if (items[target]) select(target);
  };

  const active = hovered && hovered.index !== selectedIndex && columns[hovered.index];
  const isDimmed = (index: number) => (hovered || picked) && index !== hovered?.index && index !== selectedIndex;
  const hover = (index: number, { pointerType }: PointerEvent) =>
    pointerType === "mouse" && setHovered({ index, scrollLeft: ref.current?.scrollLeft ?? 0 });
  const pickedDay = picked ? t.format.day(picked.date) : "";
  const pickedPapers = picked ? papers.filter((paper) => paper.date === picked.date) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex">
        {active && (
          <SittingTooltip
            date={active.item.date}
            grades={active.item.grades}
            center={CHART.axisWidth + centerOf(hovered.index) - hovered.scrollLeft}
            viewportWidth={CHART.axisWidth + viewportWidth}
          />
        )}
        <svg width={CHART.axisWidth} height={CHART.height} className="shrink-0" aria-hidden>
          {GRID_SHARES.map((share) => (
            <text key={share} x={CHART.axisWidth - 8} y={y(share) + 4} textAnchor="end" className="fill-muted-foreground text-xs">
              {t.format.percent(share)}
            </text>
          ))}
        </svg>
        <div ref={ref} className="min-w-0 flex-1 overflow-x-auto" onScroll={() => setHovered(null)}>
          <svg
            width={width}
            height={CHART.height}
            viewBox={`0 0 ${width} ${CHART.height}`}
            className="block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            role="slider"
            tabIndex={0}
            aria-label={first && last ? t.course.sittings(part.sittings.length, first.date, last.date) : undefined}
            aria-valuemin={1}
            aria-valuemax={items.length}
            aria-valuenow={(picked ? selectedIndex : lastIndex) + 1}
            aria-valuetext={picked && `${pickedDay}, ${t.course.passed(passRateOf(picked.grades))}`}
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
                  const top = y(segment.end) + (index < segments.length - 1 ? CHART.gradeGap : 0);
                  return (
                    <rect
                      key={segment.grade}
                      y={top}
                      width={column.width}
                      height={Math.max(0, y(segment.start) - top)}
                      className={GRADE_FILL[segment.grade]}
                    />
                  );
                })}
                {daysWithPaper.has(column.item.date) && (
                  <rect y={y(0) + CHART.markGap} width={column.width} height={CHART.markHeight} className="fill-foreground" />
                )}
                <rect width={column.width + CHART.examGap} height={CHART.height} fill="transparent" />
              </g>
            ))}
            {years.map(({ year, x, labelX }) => (
              <g key={year} className="pointer-events-none">
                <line
                  x1={x + 0.5}
                  x2={x + 0.5}
                  y1={CHART.height - 2 - CHART.yearTick}
                  y2={CHART.height - 2}
                  className="stroke-muted-foreground/50"
                />
                {labelX !== null && (
                  <text x={labelX + CHART.yearGap} y={CHART.height - 6} className="fill-muted-foreground text-xs">
                    {year}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" style={{ paddingLeft: CHART.axisWidth }}>
        <p>{t.course.columnWidth}</p>
        {items.some((item) => daysWithPaper.has(item.date)) && (
          <p className="flex items-center gap-2">
            <span className="w-4 shrink-0 bg-foreground" style={{ height: CHART.markHeight }} aria-hidden />
            {t.papers.mark}
          </p>
        )}
      </div>
      {picked && (
        // The margin keeps it clear of the back-to-top button when scrolled into view.
        <div
          ref={detailsRef}
          className="flex scroll-mb-16 flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border p-2 text-sm tabular-nums"
        >
          <div className="flex grow items-center gap-2">
            <div className="flex">
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label={t.course.previousSitting}
                disabled={!items[previousIndex]}
                onClick={() => items[previousIndex] && select(previousIndex)}
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label={t.course.nextSitting}
                disabled={!items[nextIndex]}
                onClick={() => items[nextIndex] && select(nextIndex)}
              >
                <ChevronRightIcon />
              </Button>
            </div>
            <div className="whitespace-nowrap">
              <SittingSummary day={pickedDay} grades={picked.grades} />
            </div>
          </div>
          {/* On a phone this is a second line, below the close button. */}
          <div className="order-1 flex w-full flex-wrap items-center gap-x-5 gap-y-1 px-2 sm:order-none sm:w-auto sm:px-0">
            <GradeTally grades={picked.grades} className="w-full sm:w-auto" />
            {pickedPapers.map((paper) => (
              <span key={paper.variant ?? ""} className="flex items-center gap-3">
                {paper.variant && <span className="text-muted-foreground">{paper.variant}</span>}
                <PaperLinks paper={paper} day={[pickedDay, paper.variant].filter(Boolean).join(", ")} className="py-1.5 font-medium" />
              </span>
            ))}
            {papers.length > 0 && !pickedPapers.length && <span className="py-1.5 text-muted-foreground">{t.papers.none}</span>}
          </div>
          <Button variant="ghost" size="icon-lg" aria-label={t.course.closeSitting} onClick={() => onSelect(undefined)}>
            <XIcon />
          </Button>
        </div>
      )}
    </div>
  );
}

function SittingSummary({ day, grades }: { day: string; grades: GradeCounts }) {
  const t = useMessages();
  return (
    <>
      <div className="font-medium">{day}</div>
      <div className="text-muted-foreground tabular-nums">
        {t.course.passed(passRateOf(grades))} · {t.attempts(attemptsOf(grades))}
      </div>
    </>
  );
}

function SittingTooltip({
  date,
  grades,
  center,
  viewportWidth,
}: {
  date: string;
  grades: GradeCounts;
  center: number;
  viewportWidth: number;
}) {
  const t = useMessages();
  const share = viewportWidth ? center / viewportWidth : 0;
  const align = share < CHART.tooltipEdge ? "translate-x-0" : share > 1 - CHART.tooltipEdge ? "-translate-x-full" : "-translate-x-1/2";
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-full z-30 mb-2 rounded-md border bg-popover px-3 py-2 text-sm whitespace-nowrap text-popover-foreground shadow-md",
        align,
      )}
      style={{ left: center }}
    >
      <SittingSummary day={t.format.day(date)} grades={grades} />
      <GradeTally grades={grades} className="mt-2 flex-nowrap" />
    </div>
  );
}
