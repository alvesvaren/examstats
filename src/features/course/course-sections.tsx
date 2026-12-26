import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { AverageGradeCell, PassRateCell } from "@/components/course-cells";
import type { CatalogCourse } from "@/domain/catalog";
import type { InLanguage } from "@/domain/names";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { useRowLink } from "@/hooks/use-row-link";

const MAX_LISTED = 8;

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-base font-semibold tracking-tight">{children}</h2>;
}

const INSTANCE_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_8.5rem_4.5rem_4.5rem_5.5rem]";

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
        <span className="hidden text-right sm:block">{t.papers.kinds.exam}</span>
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
      <span className="hidden text-right text-muted-foreground tabular-nums sm:block">
        {course.paperCount > 0 ? t.format.count(course.paperCount) : "–"}
      </span>
      <span className="hidden text-right tabular-nums sm:block">{t.format.month(course.lastResult)}</span>
    </li>
  );
}
