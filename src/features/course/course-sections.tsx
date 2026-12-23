import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { AverageGradeCell, PassRateCell } from "@/components/course-cells";
import { GradeBar, GradeChip } from "@/components/grade";
import { GRADE_STYLE } from "@/components/grade-style";
import type { CatalogCourse } from "@/domain/catalog";
import { GRADES, attemptsOf, passRateOf, sumCounts } from "@/domain/grades";
import type { InLanguage } from "@/domain/names";
import type { Part } from "@/domain/course-stats";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { useRowLink } from "@/hooks/use-row-link";

const MAX_LISTED = 8;

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-sm font-medium text-muted-foreground">{children}</h2>;
}

export function GradeBreakdown({ part }: { part: Part }) {
  const t = useMessages();
  const counts = sumCounts(part.sittings.map((s) => s.grades));
  const total = attemptsOf(counts);
  const grades = GRADES.filter((grade) => counts[grade] > 0);
  return (
    <section>
      <SectionTitle>{t.course.allGrades(total)}</SectionTitle>
      <div className="flex h-6 gap-px overflow-hidden rounded-md">
        {grades.map((grade) => (
          <span key={grade} className={GRADE_STYLE[grade].bg} style={{ flexGrow: counts[grade] }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-col-reverse gap-1.5 text-sm tabular-nums">
        {grades.map((grade) => (
          <li key={grade} className="flex items-center gap-2">
            <GradeChip grade={grade} />
            {t.format.count(counts[grade])}
            <span className="ml-auto text-muted-foreground">{t.format.percent(counts[grade] / total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OtherParts({ parts, selected }: { parts: Part[]; selected: number }) {
  const t = useMessages();
  const others = parts.map((part, index) => ({ part, index })).filter(({ index }) => index !== selected);
  if (!others.length) return null;
  return (
    <section>
      <SectionTitle>{t.course.otherParts}</SectionTitle>
      <ul className="flex flex-col text-sm">
        {others.slice(0, MAX_LISTED).map(({ part, index }) => {
          const counts = sumCounts(part.sittings.map((s) => s.grades));
          return (
            <li key={index} className="border-t first:border-t-0">
              <Link
                from="/course/$code"
                search={(prev) => ({ ...prev, part: index, sitting: undefined })}
                className="flex items-center gap-3 py-2 hover:underline"
              >
                <span className="min-w-0 flex-1 truncate">{t.part(part.type)}</span>
                <span className="text-muted-foreground tabular-nums">{t.format.percent(passRateOf(counts))}</span>
                <GradeBar grades={counts} label={t.part(part.type)} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const INSTANCE_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_8.5rem_4.5rem_5.5rem]";

export function OtherInstances({ courses, programmes }: { courses: CatalogCourse[]; programmes: Record<string, InLanguage> }) {
  const t = useMessages();
  if (!courses.length) return null;
  return (
    <section>
      <SectionTitle>{t.course.otherInstances}</SectionTitle>
      <div className={cn(INSTANCE_GRID, "border-b pb-2 text-xs text-muted-foreground")}>
        <span>{t.list.columns.name}</span>
        <span className="text-right">{t.list.columns.passRate}</span>
        <span className="hidden text-right sm:block">{t.list.columns.averageGrade}</span>
        <span className="hidden text-right sm:block">{t.list.columns.lastResult}</span>
      </div>
      <ul className="flex flex-col text-sm">
        {courses.slice(0, MAX_LISTED).map((course) => (
          <OtherInstance
            key={course.code}
            course={course}
            programmeName={course.programme ? programmes[course.programme]?.name : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

/** The whole row links to the course. */
function OtherInstance({ course, programmeName }: { course: CatalogCourse; programmeName: string | undefined }) {
  const t = useMessages();
  const canHover = useCanHover();
  const { linkRef, onClick } = useRowLink<HTMLAnchorElement>();
  return (
    <li
      onClick={onClick}
      className={cn(INSTANCE_GRID, "relative cursor-pointer border-b py-2 hover:bg-muted/50", course.ended && "text-muted-foreground")}
    >
      <span className="min-w-0">
        <Link
          ref={linkRef}
          to="/course/$code"
          params={{ code: course.code }}
          className="font-medium tabular-nums after:absolute after:inset-0"
        >
          {course.code}
        </Link>
        <span className="block truncate text-xs text-muted-foreground">{programmeName}</span>
      </span>
      <PassRateCell grades={course.recentGrades} muted={course.ended} interactive={canHover} />
      <span className="hidden justify-end sm:flex">
        <AverageGradeCell grades={course.recentGrades} interactive={canHover} />
      </span>
      <span className="hidden text-right tabular-nums sm:block">{t.format.month(course.lastResult)}</span>
    </li>
  );
}
