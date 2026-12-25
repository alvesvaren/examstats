import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { GradeBar } from "@/components/grade";
import { MetricLabel } from "@/components/metric-label";
import { Tip } from "@/components/ui/overlays";
import { Badge, Button } from "@/components/ui/primitives";
import { ToggleDetail, ToggleGroup, ToggleItem } from "@/components/ui/toggle";
import { catalogQuery, courseQuery } from "@/data/queries";
import { latestExam } from "@/domain/course-stats";
import { papersOfPart } from "@/domain/exam-papers";
import { gradeSpreadOf } from "@/domain/grades";
import { normalize, type InLanguage } from "@/domain/names";
import { courseYearSummary, roundsThisYear, type CoursePlacement, type PlanInfo } from "@/domain/programme-plans";
import { useLanguage, useMessages } from "@/hooks/use-preferences";
import { GradeBreakdown, OtherInstances, OtherParts } from "./course-sections";
import { ALL_ROUNDS, CourseSurvey, SURVEY_ID } from "./course-survey";
import { ExamPapers, PAPERS_ID } from "./exam-papers";
import { ExamTimeline } from "./exam-timeline";

const route = getRouteApi("/course/$code");
const MAX_PART_TABS = 6;

export function CoursePage() {
  const { code } = route.useParams();
  const { part: partIndex = 0, survey, sitting } = route.useSearch();
  const language = useLanguage();
  const t = useMessages();
  const { data: snapshot } = useSuspenseQuery(catalogQuery(language));
  const { course: loaded } = route.useLoaderData();
  const course = snapshot.courses.find((c) => c.code === code) ?? loaded;
  const { data: detail } = useSuspenseQuery(courseQuery(code));
  const navigate = route.useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();

  const selected = detail.parts[partIndex] ? partIndex : 0;
  const part = detail.parts[selected];
  const latest = latestExam(detail.parts[0]?.sittings ?? []);
  const credits = detail.placements[0]?.credits;
  const moduleCredits = new Map(detail.placements.flatMap((p) => p.modules).map((m) => [m.code, m.credits]));
  const seats = t.course.seatsIn(
    roundsThisYear(detail.placements).flatMap(({ periods, seats: s }) => (s ? { seats: s, periods: t.periods(periods) } : [])),
  );
  const otherInstances = snapshot.courses
    .filter((c) => c.code !== code && normalize(c.swedishName) === normalize(course.swedishName))
    .toSorted((a, b) => (b.lastResult ?? "").localeCompare(a.lastResult ?? ""));

  const updateSearch = (changes: Partial<ReturnType<typeof route.useSearch>>) =>
    navigate({ search: (prev) => ({ ...prev, ...changes }), replace: true, resetScroll: false });

  const gradeSpread = gradeSpreadOf(course.recentGrades);
  const stats: { label: ReactNode; value: string; detail?: ReactNode }[] = [
    {
      label: <MetricLabel metric="passRate">{t.course.passRate}</MetricLabel>,
      value: t.format.percent(course.passRate),
      detail: <GradeBar grades={course.recentGrades} label={t.metrics.recent} className="mt-1 w-full" />,
    },
    {
      label: <MetricLabel metric="averageGrade">{t.course.averageGrade}</MetricLabel>,
      value: t.format.grade(course.averageGrade),
      detail: gradeSpread && t.medianAndSd(gradeSpread.median, gradeSpread.sd),
    },
    {
      label: <MetricLabel metric="attemptsPerYear">{t.course.attemptsPerYear}</MetricLabel>,
      value: t.format.count(course.attemptsPerYear),
      detail: seats,
    },
    {
      label: t.course.latestExam,
      value: t.format.percent(latest?.passRate ?? null),
      detail: latest && `${t.format.day(latest.date)} · ${t.attempts(latest.attempts)}`,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 self-start"
        onClick={() => (canGoBack ? router.history.back() : navigate({ to: "/" }))}
      >
        <ArrowLeftIcon />
        {t.course.back}
      </Button>

      <header className="flex flex-col gap-1.5">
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
              className="inline-flex items-center gap-0.5 underline-offset-4 hover:text-foreground hover:underline"
            >
              {t.course.syllabus}
              <ArrowUpRightIcon className="size-3.5" />
            </a>
          )}
          {course.rating !== null && (
            // The rating counts every round, so the survey opens on all of them.
            <SectionLink hash={SURVEY_ID} survey={ALL_ROUNDS}>
              {t.course.rating(course.rating)}
            </SectionLink>
          )}
          {detail.papers.length > 0 && <SectionLink hash={PAPERS_ID}>{t.papers.count(detail.papers.length)}</SectionLink>}
        </div>
      </header>

      {detail.placements.length > 0 && (
        <CourseThisYear placements={detail.placements} plans={snapshot.plans} programmes={snapshot.programmes} />
      )}

      <dl className="grid grid-cols-2 overflow-hidden rounded-lg border md:grid-cols-4">
        {stats.map(({ label, value, detail: note }, i) => (
          <div
            key={i}
            className="flex flex-col gap-1 border-b p-4 odd:border-r nth-last-[-n+2]:border-b-0 md:border-r md:border-b-0 md:last:border-r-0"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            {note && <dd className="text-xs text-muted-foreground tabular-nums">{note}</dd>}
          </div>
        ))}
      </dl>

      {part ? (
        <section className="flex flex-col gap-3">
          {detail.parts.length > 1 && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={String(selected)}
              onValueChange={(value) => value && updateSearch({ part: Number(value), sitting: undefined })}
              className="flex-wrap"
            >
              {detail.parts.slice(0, MAX_PART_TABS).map((p, index) => {
                const partCredits = moduleCredits.get(p.code);
                return (
                  <ToggleItem key={index} value={String(index)}>
                    {t.part(p.type)}
                    {partCredits !== undefined && <ToggleDetail>{t.credits(partCredits)}</ToggleDetail>}
                  </ToggleItem>
                );
              })}
            </ToggleGroup>
          )}
          <ExamTimeline
            key={`${code} ${selected}`}
            part={part}
            papers={papersOfPart(detail.papers, part)}
            selected={sitting}
            onSelect={(date) => updateSearch({ sitting: date })}
          />
        </section>
      ) : (
        <p className="text-muted-foreground">{t.course.noResults}</p>
      )}

      <div className={cn("grid gap-10 pt-2", detail.papers.length > 0 && "lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]")}>
        <ExamPapers key={code} papers={detail.papers} parts={detail.parts} otherInstances={otherInstances} selected={sitting} />
        <div className={cn("grid content-start gap-10 md:grid-cols-2", detail.papers.length > 0 && "lg:grid-cols-1")}>
          {part && <GradeBreakdown part={part} />}
          <OtherParts parts={detail.parts} selected={selected} />
        </div>
      </div>
      <CourseSurvey
        rounds={detail.evaluations}
        selected={survey}
        onSelect={(key) => updateSearch({ survey: key })}
        fetchedAt={snapshot.evaluationsFetchedAt}
      />
      <OtherInstances courses={otherInstances} programmes={snapshot.programmes} />
    </div>
  );
}

/** Links to a section further down, replacing history so Back still leaves the course. */
function SectionLink({ hash, survey, children }: { hash: string; survey?: string; children: string }) {
  return (
    <Link
      from={route.id}
      to="."
      search={(prev) => ({ ...prev, ...(survey && { survey }) })}
      hash={hash}
      replace
      className="inline-flex items-center gap-0.5 tabular-nums underline-offset-4 hover:text-foreground hover:underline"
    >
      {children}
      <ArrowDownIcon className="size-3.5" />
    </Link>
  );
}

/** Years as short ranges, such as "1–2" or "1, 3". */
function formatYears(years: readonly number[]) {
  const ranges: number[][] = [];
  for (const year of years) {
    const last = ranges.at(-1);
    if (last?.at(-1) === year - 1) last.push(year);
    else ranges.push([year]);
  }
  return ranges.map((r) => (r.length > 1 ? `${r[0]}–${r.at(-1)}` : String(r[0]))).join(", ");
}

/** When the course runs this academic year, who examines it, and what the programmes that plan it ask. */
function CourseThisYear({
  placements,
  plans,
  programmes: names,
}: {
  placements: CoursePlacement[];
  plans: PlanInfo;
  programmes: Readonly<Record<string, InLanguage>>;
}) {
  const t = useMessages();
  const { rounds, requirements } = courseYearSummary(placements, t.ruleNames(plans.ruleNames));
  return (
    <section className="grid gap-x-10 gap-y-3.5 text-sm lg:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-muted-foreground">
          {rounds.some((r) => r.examiners.length > 0) ? t.course.examiners(plans.academicYear) : plans.academicYear}
        </h2>
        <ul className="flex flex-col gap-0.5">
          {rounds.map(({ periods, examiners }) => (
            <li key={periods.join("-")}>
              <span className="font-medium">{t.periods(periods)}</span>
              {examiners.length > 0 && (
                <span className="text-muted-foreground">
                  {" · "}
                  {t.format.listParts(examiners).map((part, i) =>
                    part.type === "element" ? (
                      <Link key={i} to="/" search={{ examiner: part.value }} className="text-foreground underline-offset-4 hover:underline">
                        {part.value}
                      </Link>
                    ) : (
                      part.value
                    ),
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <dl className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1">
        {requirements.map(({ requirement, programmes }) => (
          <div key={requirement.label} className="contents">
            <dt className="text-muted-foreground">{t.requirement(requirement)}</dt>
            <dd className="flex flex-wrap gap-x-3 gap-y-0.5">
              {programmes.map(({ code, name, years }) => (
                <Tip key={code} content={t.course.programmeYears(names[code]?.name ?? name, years)}>
                  <Link to="/planner" search={{ programme: code, year: years[0] }} className="underline-offset-4 hover:underline">
                    {code}
                    <span className="ml-1 text-muted-foreground tabular-nums">{formatYears(years)}</span>
                  </Link>
                </Tip>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
