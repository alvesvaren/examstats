import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, ChevronDownIcon } from "lucide-react";
import { memo, type CSSProperties, type ReactNode } from "react";
import { cn } from "cn";
import { AverageGradeCell, PassRateCell, StackedCell, SurveyCell, TrendCell } from "@/components/course-cells";
import { SizeBar } from "@/components/marks";
import { MetricInfo, type Metric } from "@/components/metric-label";
import { SortHeader } from "@/components/sort-header";
import { SurveyColumnPicker } from "@/components/survey-column";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
import { useElementSize } from "@/hooks/use-element-size";
import { useCanHover, useIsWide } from "@/hooks/use-media-query";
import { useRowLink } from "@/hooks/use-row-link";
import { useScrollLeftSync } from "@/hooks/use-scroll-left-sync";
import { useWindowVirtualList } from "@/hooks/use-window-virtual-list";
import { useMessages } from "@/hooks/use-messages";
import type { Messages } from "@/lib/i18n/en";
import { inScopeOf } from "./list-search";

/**
 * Below `lg` the table scrolls sideways, and a course's code and programme sit under its name instead of in columns of
 * their own. A phone then shows the attempts and the pass rate beside the name before anyone scrolls. The minimum width is
 * the fixed columns, the survey column, the gaps, the padding and the narrowest course column. It goes on the header's
 * grid and on the box of rows, which both hold the padding, so their columns line up.
 */
const TABLE_WIDTH = "min-w-[calc(41.25rem_+_var(--survey-column))]";
/**
 * The survey column is as wide as its header, which changes with the question picked and the language, so its values
 * sit as close to the grade as the other columns sit to each other. `--survey-column` holds its width.
 */
const GRID = cn(
  "grid items-center gap-x-4",
  "grid-cols-[minmax(10rem,1fr)_5rem_4.75rem_4rem_var(--survey-column)_5.5rem_5rem] lg:grid-cols-[3.75rem_minmax(0,1fr)_4.25rem_5rem_5.25rem_4rem_var(--survey-column)_5.5rem_5rem]",
);
/** Stays in view while the table scrolls sideways, covering what scrolls under it, with an edge once something has. */
const PINNED =
  "sticky left-0 z-20 -ml-2 self-stretch bg-background pr-2 pl-2 group-data-scrolled/table:shadow-[1px_0_0_var(--color-border)]";
/**
 * Row heights in pixels. The virtual list places rows by them, and the rows are sized by them. A row has room for a name
 * on two lines, and below `lg` for the code under it.
 */
const ROW_HEIGHT = 61;
const WIDE_ROW_HEIGHT = 53;
const TOGGLE_ROW_HEIGHT = 56;

interface Column {
  key: SortKey;
  metric?: Metric;
  align?: "center" | "end";
  /** The column of a course survey question, which the reader picks. */
  survey?: boolean;
}

/** The columns with the course survey question the reader picked, right before the trend of the course's rating. */
const columnsOf = (survey: Question): Column[] =>
  BASE_COLUMNS.flatMap((column): Column[] =>
    column.key === "trend" ? [{ key: surveySortKey(survey), align: "end", survey: true }, column] : [column],
  );

const BASE_COLUMNS = [
  { key: "name" },
  { key: "programme", align: "center" },
  { key: "attemptsPerYear", metric: "attemptsPerYear", align: "end" },
  { key: "passRate", metric: "passRate", align: "end" },
  { key: "averageGrade", metric: "averageGrade", align: "end" },
  { key: "trend", metric: "trend", align: "end" },
  { key: "lastResult", align: "end" },
] as const satisfies (Column & { key: keyof Messages["list"]["columns"] })[];

type Item = { kind: "course"; course: CatalogCourse } | { kind: "new"; course: CatalogNewCourse } | { kind: "ended"; count: number };

/** The virtual list's key of an item, unique across its kinds. */
function itemKey(item: Item | undefined) {
  if (item?.kind === "course") return item.course.code;
  if (item?.kind === "new") return `new:${item.course.code ?? item.course.name}`;
  return "ended";
}

interface CourseTableProps {
  active: CatalogCourse[];
  /** Courses without results, which come after the active courses. */
  newCourses: CatalogNewCourse[];
  ended: CatalogCourse[];
  showEnded: boolean;
  onToggleEnded: () => void;
  sort: SortKey;
  dir: SortDir;
  onSortChange: (sort: SortKey, dir: SortDir) => void;
  /** The course survey question the survey column shows. */
  survey: Question;
  onPickSurvey: (question: Question) => void;
  /** The search, to show which examiner a course matched by. */
  query: string;
  programmes: Record<string, InLanguage>;
  maxAttempts: number;
  /** Pixels between the top of the viewport and the sticky header, for what sticks above it. */
  stickyTop: number;
}

export function CourseTable({
  active,
  newCourses,
  ended,
  showEnded,
  onToggleEnded,
  sort,
  dir,
  onSortChange,
  survey,
  onPickSurvey,
  query,
  programmes,
  maxAttempts,
  stickyTop,
}: CourseTableProps) {
  const canHover = useCanHover();
  const rowHeight = useIsWide() ? WIDE_ROW_HEIGHT : ROW_HEIGHT;
  const t = useMessages();
  const {
    leaderRef: bodyRef,
    followerRef: headerRef,
    onLeaderScroll,
    onFollowerScroll,
  } = useScrollLeftSync<HTMLDivElement, HTMLDivElement>();
  const { ref: surveyHeaderRef, width: surveyHeaderWidth } = useElementSize<HTMLDivElement>();
  const items: Item[] = [
    ...active.map((course) => ({ kind: "course" as const, course })),
    ...newCourses.map((course) => ({ kind: "new" as const, course })),
    ...(ended.length ? [{ kind: "ended" as const, count: ended.length }] : []),
    ...(showEnded ? ended.map((course) => ({ kind: "course" as const, course })) : []),
  ];
  const sortBy = (key: SortKey) => onSortChange(key, key === sort ? flip(dir) : defaultSortDir(key));
  const columnLabels: Partial<Record<SortKey, string>> = t.list.columns;
  const labelOf = (column: Column) => (column.survey ? t.survey.questions[survey].short : (columnLabels[column.key] ?? column.key));
  // The values of the survey column take 3rem.
  const surveyColumn: CSSProperties & Record<"--survey-column", string> = { "--survey-column": `max(3rem, ${surveyHeaderWidth}px)` };

  // A box that scrolls sideways cannot also stick to the page, so the header sits outside it and follows its scroll.
  return (
    <div style={surveyColumn} className="relative">
      <div
        ref={headerRef}
        onScroll={onFollowerScroll}
        className="group/table sticky z-30 overflow-hidden border-b bg-background"
        style={{ top: stickyTop }}
      >
        <div className={cn(GRID, TABLE_WIDTH, "px-2 py-2 text-xs text-muted-foreground")}>
          {columnsOf(survey).map((column) => (
            <SortHeader
              // The survey header keeps its element when the question changes, so its size stays measured.
              key={column.survey ? "survey" : column.key}
              ref={column.survey ? surveyHeaderRef : undefined}
              sortKey={column.key}
              label={labelOf(column)}
              sort={sort}
              dir={dir}
              onSort={sortBy}
              className={cn(
                column.align === "end" && "justify-end",
                column.align === "center" && "justify-center",
                // It heads the code too, where that has a column.
                column.key === "name" && cn(PINNED, "lg:col-span-2"),
                column.key === "programme" && "hidden lg:flex",
                // Sized by its content, which sets the column's width.
                column.survey && "w-max justify-self-end",
              )}
            >
              {column.metric && <MetricInfo metric={column.metric} name={labelOf(column).toLowerCase()} />}
              {column.survey && <SurveyColumnPicker question={survey} onPick={onPickSurvey} />}
            </SortHeader>
          ))}
        </div>
      </div>
      <div ref={bodyRef} onScroll={onLeaderScroll} className="group/table peer overflow-x-auto overscroll-x-none">
        <VirtualRows
          // The virtual list keeps the places it has worked out, so another height starts it over.
          key={rowHeight}
          rowHeight={rowHeight}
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

interface VirtualRowsProps extends Pick<CourseTableProps, "showEnded" | "onToggleEnded" | "programmes" | "maxAttempts"> {
  rowHeight: number;
  items: Item[];
  survey: Question;
  query: string;
  canHover: boolean;
}

function VirtualRows({ rowHeight, items, survey, query, canHover, showEnded, onToggleEnded, programmes, maxAttempts }: VirtualRowsProps) {
  const t = useMessages();
  const { listRef, virtualizer } = useWindowVirtualList({
    count: items.length,
    rowHeight: (index) => (items[index]?.kind === "ended" ? TOGGLE_ROW_HEIGHT : rowHeight),
    getItemKey: (index) => itemKey(items[index]),
  });

  return (
    <div
      ref={listRef}
      className={cn("relative [overflow-anchor:none] row-lines", TABLE_WIDTH)}
      style={{ height: virtualizer.getTotalSize(), "--row-height": `${rowHeight}px` } as CSSProperties}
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

interface CourseRowProps {
  course: CatalogCourse;
  survey: Question;
  /** The examiner the search matched the course by, if any. */
  examiner: string | undefined;
  /** False on touch screens, where tooltips would swallow taps on the row link. */
  canHover: boolean;
  programmeName?: string;
  maxAttempts: number;
}

/** Rings the row whose link has keyboard focus, above the cells that cover the link. */
const ROW_LINK = "absolute inset-0 focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** The code in a column of its own. */
function CourseCode({ code }: { code: string | null }) {
  return <span className="hidden text-sm text-muted-foreground tabular-nums lg:block">{code}</span>;
}

interface CourseNameProps {
  name: ReactNode;
  ended?: boolean;
  /** What wider screens have columns for, such as the code. */
  narrowDetails: readonly (string | null)[];
  /** What else tells the course apart, on every screen. */
  details?: readonly (string | undefined)[];
  className?: string;
}

/** The pinned cell with a course's name. Taps pass through it to the row link below. */
function CourseName({ name, ended = false, narrowDetails, details = [], className }: CourseNameProps) {
  const line = "truncate text-xs text-muted-foreground tabular-nums";
  const shared = details.filter(Boolean);
  return (
    <div className={cn(PINNED, "pointer-events-none flex min-w-0 flex-col justify-center gap-0.5 group-hover:bg-row-hover", className)}>
      <span
        className={cn(
          "line-clamp-2 text-sm leading-tight lg:text-base lg:leading-tight",
          shared.length > 0 && "lg:line-clamp-1",
          !ended && "font-medium",
        )}
      >
        {name}
      </span>
      <span className={cn(line, "lg:hidden")}>{[...narrowDetails.filter(Boolean), ...shared].join(" · ")}</span>
      {shared.length > 0 && <span className={cn(line, "hidden lg:block")}>{shared.join(" · ")}</span>}
    </div>
  );
}

/**
 * The whole row links to the course. Controls inside it sit above the link with `relative z-10`.
 * Memoized because the virtualizer re-renders on every scroll frame and rows carry several tooltips.
 */
const CourseRow = memo(function CourseRow({ course, survey, examiner, canHover, programmeName, maxAttempts }: CourseRowProps) {
  const t = useMessages();
  const { linkRef, onClick } = useRowLink<HTMLAnchorElement>();
  const muted = course.ended && "opacity-50";
  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative h-(--row-height) cursor-pointer border-b bg-background px-2 hover:bg-row-hover",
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
        <CourseCode code={course.code} />
        <CourseName name={course.name} ended={course.ended} narrowDetails={[course.code, course.programme]} details={[examiner]} />
        <div className="hidden justify-center lg:flex">
          {course.programme && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" asChild className="relative z-10">
                  <Link from="/" to="/" search={inScopeOf({ programme: course.programme })}>
                    {course.programme}
                  </Link>
                </Badge>
              </TooltipTrigger>
              <TooltipContent>{programmeName ?? course.programme}</TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="flex justify-end">
          <StackedCell value={t.format.count(course.attemptsPerYear)} className="w-16">
            <SizeBar value={course.attemptsPerYear} max={maxAttempts} className={cn(muted)} />
          </StackedCell>
        </div>
        <div className="flex justify-end">
          <PassRateCell grades={course.recentGrades} muted={course.ended} interactive={canHover} />
        </div>
        <div className="flex justify-end">
          <AverageGradeCell grades={course.recentGrades} interactive={canHover} />
        </div>
        <div className="flex justify-end">
          <SurveyCell question={survey} answers={course.surveyAnswers[survey]} muted={course.ended} interactive={canHover} />
        </div>
        <div className="flex justify-end">
          <TrendCell trend={course.trend} delta={course.trendDelta} muted={course.ended} interactive={canHover} />
        </div>
        <div className="text-right tabular-nums">{t.format.month(course.lastResult)}</div>
      </div>
    </div>
  );
});

interface NewCourseRowProps {
  course: CatalogNewCourse;
  /** The examiner the search matched the course by, if any. */
  examiner: string | undefined;
}

/**
 * A course without results. The whole row links to chalmers.se, since the course has no page here: to its syllabus, or,
 * for a course without a code, to the course list that names it. Without a code, the row shows the master's programmes
 * whose lists name the course. Below `lg` the note sits right after the course, where the table shows it before scrolling
 * sideways.
 */
const NewCourseRow = memo(function NewCourseRow({ course, examiner }: NewCourseRowProps) {
  const t = useMessages();
  const { code } = course;
  const href = code ? t.chalmers.syllabus(code) : (course.courseList ?? t.chalmers.masters);
  return (
    <div className="group relative h-(--row-height) border-b bg-background px-2 hover:bg-row-hover">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={ROW_LINK}
        aria-label={t.onChalmers([code, course.name].filter(Boolean).join(" "))}
      />
      <div className={cn(GRID, "h-full")}>
        <CourseCode code={code} />
        <CourseName
          name={
            <>
              {course.name}
              <ArrowUpRightIcon className="ml-0.5 inline size-3.5 align-[-0.125em] text-muted-foreground" />
            </>
          }
          narrowDetails={[code]}
          details={[...(code ? [] : course.masters), examiner]}
          // Such a course has no programme, so its name takes that column too.
          className="lg:col-span-2"
        />
        <span className="col-span-6 text-xs text-muted-foreground lg:text-right">{code ? t.noResultsYet : t.newCourse}</span>
      </div>
    </div>
  );
});
