import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, CheckIcon, LockIcon, PlusIcon } from "lucide-react";
import { cn } from "cn";
import { PassRateCell, SurveyCell } from "@/components/course-cells";
import { MetricInfo } from "@/components/metric-label";
import { SortHeader, SurveyColumnPicker } from "@/components/table-header";
import { Tip } from "@/components/ui/overlays";
import { Badge } from "@/components/ui/primitives";
import { surveySortKey, type SortDir } from "@/domain/catalog";
import type { Question } from "@/domain/evaluation";
import { UNSCHEDULED, type Lane, type ListedRound, type PlannerRound, type PlannerSortKey } from "@/domain/planner";
import { useCanHover, useSurveyColumn } from "@/hooks/use-dom";
import { useMessages } from "@/hooks/use-preferences";
import { RoundMarks } from "./degree-marks";

const HEADER = "justify-end text-xs text-muted-foreground";
/** The add button, the course, its pass rate and a course survey question. `--survey-column` holds the survey header width. */
const ROW =
  "grid grid-cols-[2rem_minmax(0,1fr)_4.25rem_var(--survey-column)] items-center gap-x-2 sm:grid-cols-[2rem_minmax(0,1fr)_5.5rem_minmax(6.5rem,var(--survey-column))] sm:gap-x-3";
/** Beside both lines of a course. On phones the details below the name take the whole width instead. */
const BESIDE_COURSE = "row-start-1 sm:row-end-3";

/** The courses of one lane, sortable by pass rate and by a course survey question. */
export function CandidateTable({
  lane,
  title,
  filled,
  master,
  listed,
  courseList,
  sort,
  dir,
  survey,
  onSort,
  onPickSurvey,
  onToggle,
}: {
  lane: Lane;
  title: string;
  filled: { text: string; overfull: boolean } | undefined;
  master: string | undefined;
  listed: ListedRound[];
  courseList: string | null;
  sort: PlannerSortKey;
  dir: SortDir;
  survey: Question;
  onSort: (key: PlannerSortKey) => void;
  onPickSurvey: (question: Question) => void;
  onToggle: (round: PlannerRound) => void;
}) {
  const t = useMessages();
  const toChoose = listed.filter((l) => !l.fixed).length;
  const { ref: surveyRef, style: surveyStyle } = useSurveyColumn();
  return (
    <section style={surveyStyle}>
      {/* On phones the study periods scroll away, so this heading sticks and says how full the study period is. */}
      <div className={cn(ROW, "sticky top-0 z-20 items-end border-b bg-background py-2 sm:static sm:pt-0")}>
        <h2 className="col-span-2 text-xl font-semibold">
          {title} <span className="hidden text-base font-normal text-muted-foreground sm:inline">{t.planner.toChooseFrom(toChoose)}</span>
          {filled && (
            <span
              className={cn(
                "text-sm whitespace-nowrap tabular-nums sm:hidden",
                filled.overfull ? "font-semibold text-grade-u" : "font-normal text-muted-foreground",
              )}
            >
              {filled.text}
            </span>
          )}
        </h2>
        <SortHeader sortKey="passRate" label={t.list.columns.passRate} sort={sort} dir={dir} onSort={onSort} className={HEADER}>
          <span className="hidden sm:inline-flex">
            <MetricInfo metric="passRate" name={t.list.columns.passRate.toLowerCase()} />
          </span>
        </SortHeader>
        <SortHeader
          ref={surveyRef}
          sortKey={surveySortKey(survey)}
          label={t.survey.questions[survey].short}
          sort={sort}
          dir={dir}
          onSort={onSort}
          className={cn(HEADER, "w-max justify-self-end")}
        >
          <SurveyColumnPicker question={survey} onPick={onPickSurvey} />
        </SortHeader>
      </div>
      <ul>
        {listed.map((listedRound) => (
          <Candidate
            key={listedRound.round.key}
            {...listedRound}
            survey={survey}
            lane={lane}
            master={master}
            courseList={courseList}
            onToggle={() => onToggle(listedRound.round)}
          />
        ))}
      </ul>
      {toChoose === 0 && (
        <p className="py-6 text-muted-foreground">{listed.length > 0 ? t.planner.allInYear : t.planner.noCoursesInPeriod}</p>
      )}
    </section>
  );
}

/** Links to the course page, or to chalmers.se / the upcoming course list when there are no results yet. */
function CourseLink({ round, courseList }: { round: PlannerRound; courseList: string | null }) {
  const t = useMessages();
  const [code, ...others] = round.codes;
  const href = round.pending ? courseList : code && others.length === 0 && !round.stats ? t.chalmers.syllabus(code) : null;
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
        {round.name}
        <ArrowUpRightIcon className="ml-0.5 inline size-3.5 align-[-0.125em] text-muted-foreground" />
      </a>
    );
  }
  if (!round.pending && code && others.length === 0) {
    return (
      <Link to="/course/$code" params={{ code }} className="hover:underline">
        {round.name}
      </Link>
    );
  }
  return <>{round.name}</>;
}

function Candidate(
  props: ListedRound & { survey: Question; lane: Lane; master: string | undefined; courseList: string | null; onToggle: () => void },
) {
  const { round, survey, lane, master, courseList, fixed, picked, elsewhere, warnings, picks, marks, admission, onToggle } = props;
  const t = useMessages();
  const canHover = useCanHover();
  const { requirement, stats } = round;
  const inOtherYear = Boolean(elsewhere?.year);
  const lockedLabel = t.planner.inProgrammePlan(round.name);
  const creditsText = round.pending
    ? t.planner.creditsNotKnown
    : lane !== UNSCHEDULED && round.periods.length > 1
      ? t.planner.creditsIn(round.credits, round.periodCredits[round.periods.indexOf(lane)] ?? 0, t.periods([lane]))
      : t.credits(round.credits);
  const details = [
    // A course only a course list names has a made-up code.
    !round.pending && round.codes.join(", "),
    creditsText,
    round.block && `block ${round.block}`,
    round.seats && t.planner.seats(round.seats),
    requirement.kind !== "elective" && requirement.kind !== "compulsoryElective" && t.requirement(requirement),
    round.preliminary && t.planner.preliminary,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={cn(ROW, "gap-y-0.5 border-b py-2.5", (picked || fixed) && "bg-row-hover", elsewhere && "text-muted-foreground")}>
      <div className={cn(BESIDE_COURSE, "col-start-1")}>
        {fixed ? (
          <Tip content={lockedLabel}>
            <span
              role="img"
              aria-label={lockedLabel}
              className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground"
            >
              <LockIcon className="size-4" />
            </span>
          </Tip>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            disabled={inOtherYear}
            aria-pressed={picked}
            aria-label={
              elsewhere?.year
                ? t.planner.inOtherYear(round.name, elsewhere.year)
                : picked
                  ? t.planner.removeFromYear(round.name)
                  : t.planner.addToYear(round.name)
            }
            className={cn(
              "relative grid size-8 place-items-center rounded-full border-2 after:absolute after:-inset-1.5",
              picked ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
              inOtherYear && "cursor-not-allowed opacity-40 hover:border-border",
            )}
          >
            {picked ? <CheckIcon className="size-4" /> : <PlusIcon className="size-4" />}
          </button>
        )}
      </div>
      <div className="col-start-2 row-start-1 min-w-0 text-sm leading-snug wrap-break-word sm:self-end sm:text-base">
        <span className={cn(!elsewhere && "font-medium")}>
          <CourseLink round={round} courseList={courseList} />
        </span>
        <RoundMarks picks={picks} marks={marks} admission={admission} master={master} />
        {round.periods.length > 1 && (
          <>
            {" "}
            <Badge variant="outline" className="align-middle">
              {t.planner.runs(t.periods(round.periods))}
            </Badge>
          </>
        )}
      </div>
      <div className="col-start-2 col-end-5 row-start-2 flex min-w-0 flex-col gap-0.5 self-start sm:col-end-3">
        <span className="text-xs text-muted-foreground">{details}</span>
        {warnings.map((warning) => {
          const text =
            warning.kind === "sameLectures" ? t.planner.sameLectures(warning.name, warning.fixed) : t.planner.exclusive(warning.name);
          return (
            <span key={text} className="text-xs font-medium text-grade-u">
              {text}
            </span>
          );
        })}
        {elsewhere && (
          <span className="text-xs text-muted-foreground">
            {elsewhere.year
              ? t.planner.elsewhereInYear(elsewhere.year, elsewhere.periods)
              : t.planner.elsewhereInThisYear(t.periods(elsewhere.periods))}
          </span>
        )}
      </div>
      {stats ? (
        <>
          <div className={cn(BESIDE_COURSE, "col-start-3 flex justify-end")}>
            <PassRateCell grades={stats.recentGrades} muted={Boolean(elsewhere)} interactive={canHover} />
          </div>
          <div className={cn(BESIDE_COURSE, "col-start-4 flex justify-end")}>
            <SurveyCell question={survey} answers={stats.surveyAnswers[survey]} muted={Boolean(elsewhere)} interactive={canHover} />
          </div>
        </>
      ) : (
        <span className={cn(BESIDE_COURSE, "col-start-3 col-end-5 text-right text-xs text-muted-foreground")}>
          {round.pending ? t.newCourse : t.noResultsYet}
        </span>
      )}
    </li>
  );
}
