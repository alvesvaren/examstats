import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ArrowUpRightIcon } from "lucide-react";
import { cn } from "cn";
import { GradeBar, GradeTally } from "@/components/grade";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { catalogQuery, courseQuery } from "@/data/queries";
import { isExam, latestExam, type Part } from "@/domain/course-stats";
import { papersOfPart, type PaperList } from "@/domain/exam-papers";
import { attemptsOf, passRateOf, sumCounts } from "@/domain/grades";
import { normalize } from "@/domain/names";
import { roundsThisYear } from "@/domain/programme-plans";
import { useLanguage } from "@/hooks/use-language";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { OtherInstances } from "./course-sections";
import { CourseSurvey } from "./course-survey";
import { CourseThisYear } from "./course-this-year";
import { ExamPapers } from "./exam-papers";
import { ExamTimeline } from "./exam-timeline";
import { StatStrip } from "./stat-strip";

const route = getRouteApi("/course/$code");
const MAX_PART_TABS = 6;
/** The page's wide column and the narrow one beside it. */
const COLUMNS = "lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]";

export function CoursePage() {
  const { code } = route.useParams();
  const { part: partIndex = 0, survey, sitting, papers } = route.useSearch();
  const language = useLanguage();
  const t = useMessages();
  const { data: snapshot } = useSuspenseQuery(catalogQuery(language));
  // The loader checked that the course exists. The catalog names it in the language picked since.
  const loaded = route.useLoaderData().course;
  const course = snapshot.courses.find((c) => c.code === code) ?? loaded;
  const { data: detail } = useSuspenseQuery(courseQuery(code));
  const navigate = route.useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();

  const selected = detail.parts[partIndex] ? partIndex : 0;
  const part = detail.parts[selected];
  const [mainPart] = detail.parts;
  const latest = latestExam(mainPart?.sittings ?? []);
  const credits = detail.placements[0]?.credits;
  const moduleCredits = new Map(detail.placements.flatMap((p) => p.modules).map((m) => [m.code, m.credits]));
  const seatsText = t.course.seatsIn(
    roundsThisYear(detail.placements).flatMap(({ periods, seats }) => (seats ? { seats, periods: t.periods(periods) } : [])),
  );
  const otherInstances = snapshot.courses
    .filter((c) => c.code !== code && normalize(c.swedishName) === normalize(course.swedishName))
    .toSorted((a, b) => (b.lastResult ?? "").localeCompare(a.lastResult ?? ""));
  // Picking a survey round only swaps the summary beside the list, so the page stays where it is.
  const setSurvey = (key: string) => navigate({ search: (prev) => ({ ...prev, survey: key }), replace: true, resetScroll: false });
  // The parts have exams on different days, so the picked one goes with the part.
  const showPart = (index: number) =>
    navigate({ search: (prev) => ({ ...prev, part: index, sitting: undefined }), replace: true, resetScroll: false });
  const setSitting = (date: string | undefined) =>
    navigate({ search: (prev) => ({ ...prev, sitting: date }), replace: true, resetScroll: false });
  const setPapers = (list: PaperList) => navigate({ search: (prev) => ({ ...prev, papers: list }), replace: true, resetScroll: false });
  const goBack = () => (canGoBack ? router.history.back() : navigate({ to: "/" }));

  return (
    <div className="flex flex-col gap-8">
      <div className={cn("grid grid-cols-1 gap-6 lg:gap-x-10", detail.placements.length > 0 && COLUMNS)}>
        <header className="flex flex-col gap-5">
          <Button variant="ghost" size="sm" className="-ml-2 self-start" onClick={goBack}>
            <ArrowLeftIcon />
            {t.course.back}
          </Button>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl font-semibold tracking-tight text-balance">{course.name}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
              <span className="tabular-nums">{course.code}</span>
              {course.programme && (
                <Link to="/" search={{ programme: course.programme }} className="underline-offset-4 hover:text-foreground hover:underline">
                  {snapshot.programmes[course.programme]?.name ?? course.programme}
                </Link>
              )}
              {credits !== undefined && <span className="tabular-nums">{t.credits(credits)}</span>}
              {course.ended && <Badge variant="secondary">{t.course.ended}</Badge>}
              {detail.hasSyllabus && (
                <a
                  href={t.chalmers.syllabus(code)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-sm underline-offset-4 hover:text-foreground hover:underline"
                >
                  {t.course.syllabus}
                  <ArrowUpRightIcon className="size-3.5" />
                </a>
              )}
            </div>
          </div>
        </header>
        {detail.placements.length > 0 && (
          // Narrow screens show the numbers and the timeline first.
          <div className="order-last lg:order-none lg:pt-1">
            <CourseThisYear placements={detail.placements} plans={snapshot.plans} programmes={snapshot.programmes} />
          </div>
        )}
        <div className="lg:col-span-full">
          <StatStrip course={course} latest={latest} seats={seatsText} />
        </div>
        {part ? (
          <section className="flex flex-col gap-3 lg:col-span-full">
            {detail.parts.length > 1 && (
              <PartTabs parts={detail.parts} selected={selected} moduleCredits={moduleCredits} onSelect={showPart} />
            )}
            <ExamTimeline
              key={`${code} ${selected}`}
              part={part}
              papers={papersOfPart(detail.papers, part)}
              // Results of labs and hand-ins can come on the day of an exam that someone else examined.
              examiners={isExam(part) ? detail.examExaminers : {}}
              selected={sitting}
              onSelect={setSitting}
            />
          </section>
        ) : (
          <p className="text-muted-foreground lg:col-span-full">{t.course.noResults}</p>
        )}
      </div>

      <CourseSurvey rounds={detail.evaluations} selected={survey} onSelect={setSurvey} />
      <ExamPapers
        key={code}
        papers={detail.papers}
        parts={detail.parts}
        examiners={detail.examExaminers}
        selected={sitting}
        list={papers}
        onList={setPapers}
      />
      <OtherInstances courses={otherInstances} programmes={snapshot.programmes} />
    </div>
  );
}

interface PartTabsProps {
  parts: readonly Part[];
  selected: number;
  moduleCredits: ReadonlyMap<string, number>;
  onSelect: (index: number) => void;
}

/** Tab strip over a course's examination parts, each showing its overall pass rate and grade distribution. */
function PartTabs({ parts, selected, moduleCredits, onSelect }: PartTabsProps) {
  const t = useMessages();
  const canHover = useCanHover();
  return (
    <div role="tablist" className="flex flex-wrap gap-x-1 gap-y-1 border-b">
      {parts.slice(0, MAX_PART_TABS).map((p, index) => {
        const isSelected = index === selected;
        const partCredits = moduleCredits.get(p.code);
        const counts = sumCounts(p.sittings.map((s) => s.grades));
        const total = attemptsOf(counts);
        const tab = (
          <button
            key={index}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(index)}
            className={cn(
              "-mb-px flex flex-col items-start gap-1 border-b-2 px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSelected
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            <span className="flex items-baseline gap-1.5">
              <span>{t.part(p.type)}</span>
              {partCredits !== undefined && (
                <span className="text-xs font-normal text-muted-foreground tabular-nums">{t.credits(partCredits)}</span>
              )}
            </span>
            <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground tabular-nums">
              <span>{t.format.percent(passRateOf(counts))}</span>
              <GradeBar grades={counts} interactive={false} className={cn("h-1.5 w-14", !isSelected && "opacity-70")} />
            </span>
          </button>
        );
        if (!canHover) return tab;
        return (
          <Tooltip key={index}>
            <TooltipTrigger asChild>{tab}</TooltipTrigger>
            <TooltipContent className="flex-col items-start gap-1.5 tabular-nums">
              <span>{t.course.allGrades(total)}</span>
              <GradeTally grades={counts} />
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
