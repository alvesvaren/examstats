import { Link } from "@tanstack/react-router";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { ArrowUpRightIcon, ChevronDownIcon } from "lucide-react";
import { memo, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "cn";
import { AverageGradeCell, PassRateCell, SizeBar, StackedCell, SurveyCell, TrendCell } from "@/components/course-cells";
import { MetricInfo, type Metric } from "@/components/metric-label";
import { SortHeader, SurveyColumnPicker } from "@/components/table-header";
import { Tip } from "@/components/ui/overlays";
import { Badge } from "@/components/ui/primitives";
import {
  defaultSortDir,
  examinerNamed,
  flip,
  surveySortKey,
  type CatalogCourse,
  type CatalogNewCourse,
  type SortDir,
  type SortKey,
} from "@/domain/catalog";
import type { Question } from "@/domain/evaluation";
import type { InLanguage } from "@/domain/names";
import { useCanHover, useRowLink, useSurveyColumn } from "@/hooks/use-dom";
import { useMessages } from "@/hooks/use-preferences";
import { inScopeOf } from "./list-search";

/**
 * Below `lg` the table scrolls sideways, and a course's programme sits under its name instead of in a column of its
 * own. The minimum width goes on both header and rows so their columns stay aligned.
 */
const TABLE_WIDTH = "min-w-[calc(41.25rem_+_var(--survey-column))]";
const GRID =
  "grid items-center gap-x-4 grid-cols-[minmax(10rem,1fr)_5rem_4.75rem_4rem_var(--survey-column)_5.5rem_5rem] lg:grid-cols-[minmax(0,1fr)_4.25rem_5rem_5.25rem_4rem_var(--survey-column)_5.5rem_5rem]";
const PINNED =
  "sticky left-0 z-20 -ml-2 self-stretch bg-background pr-2 pl-2 group-data-scrolled/table:shadow-[1px_0_0_var(--color-border)]";
const ROW_LINK = "absolute inset-0 focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
const ROW_HEIGHT = 61;
const TOGGLE_ROW_HEIGHT = 56;

interface Column {
  key: SortKey;
  metric?: Metric;
  align?: "center" | "end";
  survey?: boolean;
}

const columnsOf = (survey: Question): Column[] => [
  { key: "name" },
  { key: "programme", align: "center" },
  { key: "attemptsPerYear", metric: "attemptsPerYear", align: "end" },
  { key: "passRate", metric: "passRate", align: "end" },
  { key: "averageGrade", metric: "averageGrade", align: "end" },
  { key: surveySortKey(survey), align: "end", survey: true },
  { key: "trend", metric: "trend", align: "end" },
  { key: "lastResult", align: "end" },
];

type Item = { kind: "course"; course: CatalogCourse } | { kind: "new"; course: CatalogNewCourse } | { kind: "ended"; count: number };

const itemKey = (item: Item | undefined) =>
  item?.kind === "course" ? item.course.code : item?.kind === "new" ? `new:${item.course.code ?? item.course.name}` : "ended";

/** Keeps the sticky header and scrolling body horizontally synced and sets `data-scrolled` / `data-more` attributes. */
function useHorizontalSync() {
  const bodyRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const written = useRef(0);
  const onBodyScroll = () => {
    const body = bodyRef.current;
    const header = headerRef.current;
    if (!body || !header) return;
    header.scrollLeft = body.scrollLeft;
    written.current = header.scrollLeft;
    const hasMore = Math.ceil(body.scrollLeft + body.clientWidth) < body.scrollWidth;
    for (const box of [body, header]) {
      box.toggleAttribute("data-scrolled", body.scrollLeft > 0);
      box.toggleAttribute("data-more", hasMore);
    }
  };
  const onHeaderScroll = () => {
    const body = bodyRef.current;
    const header = headerRef.current;
    if (!body || !header || header.scrollLeft === written.current) return;
    body.scrollLeft = header.scrollLeft;
  };
  const onResize = useEffectEvent(onBodyScroll);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(() => onResize());
    for (const box of [body, ...body.children]) observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return { bodyRef, headerRef, onBodyScroll, onHeaderScroll };
}

interface CourseTableProps {
  active: CatalogCourse[];
  newCourses: CatalogNewCourse[];
  ended: CatalogCourse[];
  showEnded: boolean;
  onToggleEnded: () => void;
  sort: SortKey;
  dir: SortDir;
  onSortChange: (sort: SortKey, dir: SortDir) => void;
  survey: Question;
  onPickSurvey: (question: Question) => void;
  query: string;
  programmes: Record<string, InLanguage>;
  maxAttempts: number;
  stickyTop: number;
}

export function CourseTable(props: CourseTableProps) {
  const { active, newCourses, ended, showEnded, onToggleEnded, sort, dir, onSortChange, survey, onPickSurvey } = props;
  const { query, programmes, maxAttempts, stickyTop } = props;
  const canHover = useCanHover();
  const t = useMessages();
  const { bodyRef, headerRef, onBodyScroll, onHeaderScroll } = useHorizontalSync();
  const { ref: surveyRef, style: surveyStyle } = useSurveyColumn();
  const items: Item[] = [
    ...active.map((course) => ({ kind: "course" as const, course })),
    ...newCourses.map((course) => ({ kind: "new" as const, course })),
    ...(ended.length ? [{ kind: "ended" as const, count: ended.length }] : []),
    ...(showEnded ? ended.map((course) => ({ kind: "course" as const, course })) : []),
  ];
  const sortBy = (key: SortKey) => onSortChange(key, key === sort ? flip(dir) : defaultSortDir(key));
  const columnLabels: Partial<Record<SortKey, string>> = t.list.columns;
  const labelOf = (column: Column) => (column.survey ? t.survey.questions[survey].short : (columnLabels[column.key] ?? column.key));

  // A box that scrolls sideways cannot also stick to the page, so the header sits outside it and follows its scroll.
  return (
    <div style={surveyStyle} className="relative">
      <div
        ref={headerRef}
        onScroll={onHeaderScroll}
        className="group/table sticky z-30 overflow-hidden border-b bg-background"
        style={{ top: stickyTop }}
      >
        <div className={cn(GRID, TABLE_WIDTH, "px-2 py-2 text-xs text-muted-foreground")}>
          {columnsOf(survey).map((column) => (
            <SortHeader
              key={column.survey ? "survey" : column.key}
              ref={column.survey ? surveyRef : undefined}
              sortKey={column.key}
              label={labelOf(column)}
              sort={sort}
              dir={dir}
              onSort={sortBy}
              className={cn(
                column.align === "end" && "justify-end",
                column.align === "center" && "justify-center",
                column.key === "name" && PINNED,
                column.key === "programme" && "hidden lg:flex",
                column.survey && "w-max justify-self-end",
              )}
            >
              {column.metric && <MetricInfo metric={column.metric} name={labelOf(column).toLowerCase()} />}
              {column.survey && <SurveyColumnPicker question={survey} onPick={onPickSurvey} />}
            </SortHeader>
          ))}
        </div>
      </div>
      <div ref={bodyRef} onScroll={onBodyScroll} className="group/table peer overflow-x-auto overscroll-x-none">
        <VirtualRows
          items={items}
          survey={survey}
          query={query}
          canHover={canHover}
          showEnded={showEnded}
          onToggleEnded={onToggleEnded}
          programmes={programmes}
          maxAttempts={maxAttempts}
        />
      </div>
      {/* Says that there are more columns to the right. */}
      <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-4 bg-linear-to-l from-foreground/10 to-transparent opacity-0 transition-opacity peer-data-more:opacity-100" />
    </div>
  );
}

function VirtualRows({
  items,
  survey,
  query,
  canHover,
  showEnded,
  onToggleEnded,
  programmes,
  maxAttempts,
}: Pick<CourseTableProps, "showEnded" | "onToggleEnded" | "programmes" | "maxAttempts" | "survey" | "query"> & {
  items: Item[];
  canHover: boolean;
}) {
  const t = useMessages();
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setScrollMargin(listRef.current?.offsetTop ?? 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: (index) => (items[index]?.kind === "ended" ? TOGGLE_ROW_HEIGHT : ROW_HEIGHT),
    getItemKey: (index) => itemKey(items[index]),
    overscan: 8,
    scrollMargin,
  });

  return (
    <div
      ref={listRef}
      className={cn("relative [overflow-anchor:none] row-lines", TABLE_WIDTH)}
      style={{ height: virtualizer.getTotalSize(), "--row-height": `${ROW_HEIGHT}px` } as CSSProperties}
    >
      {virtualizer.getVirtualItems().map((row) => {
        const item = items[row.index]!;
        return (
          <div
            key={row.key}
            className="absolute inset-x-0 top-0"
            style={{ transform: `translateY(${row.start - virtualizer.options.scrollMargin}px)` }}
          >
            {item.kind === "course" ? (
              <CourseRow
                course={item.course}
                survey={survey}
                examiner={query ? examinerNamed(item.course, query) : undefined}
                canHover={canHover}
                programmeName={item.course.programme ? programmes[item.course.programme]?.name : undefined}
                maxAttempts={maxAttempts}
              />
            ) : item.kind === "new" ? (
              <NewCourseRow course={item.course} examiner={query ? examinerNamed(item.course, query) : undefined} />
            ) : (
              <button
                type="button"
                onClick={onToggleEnded}
                aria-expanded={showEnded}
                style={{ height: TOGGLE_ROW_HEIGHT }}
                className="flex w-full items-center border-b bg-background text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <span className="sticky left-0 flex items-center gap-2 px-2">
                  {t.list.ended} · {t.format.count(item.count)}
                  <ChevronDownIcon className={cn("size-4 transition-transform", showEnded && "rotate-180")} />
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The pinned cell with a course's name. Taps pass through it to the row link below. */
function CourseName({
  name,
  ended = false,
  details,
  className,
}: {
  name: ReactNode;
  ended?: boolean;
  details: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(PINNED, "pointer-events-none flex min-w-0 flex-col justify-center gap-0.5 group-hover:bg-row-hover", className)}>
      <span className={cn("line-clamp-2 text-sm leading-tight lg:line-clamp-1 lg:text-base", !ended && "font-medium")}>{name}</span>
      <span className="truncate text-xs text-muted-foreground tabular-nums">{details}</span>
    </div>
  );
}

/**
 * The whole row links to the course. Controls inside it sit above the link with `relative z-10`.
 * Memoized because the virtualizer re-renders on every scroll frame and rows carry several tooltips.
 */
const CourseRow = memo(function CourseRow({
  course,
  survey,
  examiner,
  canHover,
  programmeName,
  maxAttempts,
}: {
  course: CatalogCourse;
  survey: Question;
  examiner: string | undefined;
  canHover: boolean;
  programmeName?: string;
  maxAttempts: number;
}) {
  const t = useMessages();
  const { linkRef, onClick } = useRowLink<HTMLAnchorElement>();
  return (
    <div
      style={{ height: ROW_HEIGHT }}
      onClick={onClick}
      className={cn(
        "group relative cursor-pointer border-b bg-background px-2 hover:bg-row-hover",
        course.ended && "text-muted-foreground",
      )}
    >
      <Link
        ref={linkRef}
        to="/course/$code"
        params={{ code: course.code }}
        className={ROW_LINK}
        aria-label={`${course.code} ${course.name}`}
      />
      <div className={cn(GRID, "h-full")}>
        <CourseName
          name={course.name}
          ended={course.ended}
          details={
            <>
              {course.code}
              {course.programme && <span className="lg:hidden"> · {course.programme}</span>}
              {examiner && ` · ${examiner}`}
            </>
          }
        />
        <div className="hidden justify-center lg:flex">
          {course.programme && (
            <Tip content={programmeName ?? course.programme}>
              <Badge variant="outline" asChild className="relative z-10">
                <Link from="/" to="/" search={inScopeOf({ programme: course.programme })}>
                  {course.programme}
                </Link>
              </Badge>
            </Tip>
          )}
        </div>
        <StackedCell value={t.format.count(course.attemptsPerYear)} className="w-16">
          <SizeBar value={course.attemptsPerYear} max={maxAttempts} className={cn(course.ended && "opacity-50")} />
        </StackedCell>
        <PassRateCell grades={course.recentGrades} muted={course.ended} interactive={canHover} />
        <AverageGradeCell grades={course.recentGrades} interactive={canHover} />
        <SurveyCell question={survey} answers={course.surveyAnswers[survey]} muted={course.ended} interactive={canHover} />
        <TrendCell trend={course.trend} delta={course.trendDelta} muted={course.ended} interactive={canHover} />
        <div className="text-right tabular-nums">{t.format.month(course.lastResult)}</div>
      </div>
    </div>
  );
});

const NewCourseRow = memo(function NewCourseRow({ course, examiner }: { course: CatalogNewCourse; examiner: string | undefined }) {
  const t = useMessages();
  const { code } = course;
  const href = code ? t.chalmers.syllabus(code) : (course.courseList ?? t.chalmers.masters);
  return (
    <div style={{ height: ROW_HEIGHT }} className="group relative border-b bg-background px-2 hover:bg-row-hover">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={ROW_LINK}
        aria-label={t.onChalmers([code, course.name].filter(Boolean).join(" "))}
      />
      <div className={cn(GRID, "h-full")}>
        <CourseName
          name={
            <>
              {course.name}
              <ArrowUpRightIcon className="ml-0.5 inline size-3.5 align-[-0.125em] text-muted-foreground" />
            </>
          }
          details={[code ?? course.masters.join(" · "), examiner].filter(Boolean).join(" · ")}
          className="lg:col-span-2"
        />
        <span className="col-span-6 text-xs text-muted-foreground lg:text-right">{code ? t.noResultsYet : t.newCourse}</span>
      </div>
    </div>
  );
});
