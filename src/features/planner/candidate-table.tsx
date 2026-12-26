import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, CheckIcon, LockIcon, PlusIcon } from "lucide-react";
import type { CSSProperties, ReactNode, Ref } from "react";
import { cn } from "cn";
import { PassRateCell, SurveyCell } from "@/components/course-cells";
import { MetricInfo } from "@/components/metric-label";
import { SortHeader } from "@/components/sort-header";
import { SurveyColumnPicker } from "@/components/survey-column";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { surveySortKey, type SortDir } from "@/domain/catalog";
import type { Question } from "@/domain/evaluation";
import { UNSCHEDULED, type Lane, type ListedRound, type PlannerRound, type PlannerSortKey, type RoundWarning } from "@/domain/planner";
import { useElementSize } from "@/hooks/use-element-size";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import type { Messages } from "@/lib/i18n/en";
import { RoundMarks } from "./degree-marks";
import { laneFill, laneLabel, type LaneFill } from "./lane-words";

/** Sort headers sit right-aligned over their numbers. */
const HEADER = "justify-end text-xs text-muted-foreground";
/**
 * The add button, the course, its pass rate and a course survey question. A narrow list gets narrower numbers, so the
 * name keeps its room. The survey column is at least as wide as its header, which `--survey-column` holds the width of.
 */
const ROW =
  "grid grid-cols-[2rem_minmax(0,1fr)_4.25rem_var(--survey-column)] items-center gap-x-2 @xl:grid-cols-[2rem_minmax(0,1fr)_5.5rem_minmax(6.5rem,var(--survey-column))] @xl:gap-x-3";
/** Beside both lines of a course. In a narrow list the details below the name take the whole width instead. */
const BESIDE_COURSE = "row-start-1 @xl:row-end-3";

interface CandidateTableProps {
  ref: Ref<HTMLElement>;
  /** The lane the list shows. */
  lane: Lane;
  /** What the lane holds of the year. */
  fill: LaneFill | undefined;
  /** The code of the master's programme whose admission the courses' markers count towards. */
  master: string | undefined;
  listed: ListedRound[];
  /** The course list of an upcoming master's programme, which the courses only it names link to. */
  courseList: string | null;
  /** The rule marker hovered in the checklist; courses that do not count towards it dim. */
  highlightedMarker: number | null;
  sort: PlannerSortKey;
  dir: SortDir;
  /** The course survey question the list shows. */
  survey: Question;
  onSort: (key: PlannerSortKey) => void;
  onPickSurvey: (question: Question) => void;
  onToggle: (round: PlannerRound) => void;
}

/**
 * The courses of one lane, sortable by pass rate and by a course survey question: those to choose between, and those
 * every student takes, locked.
 */
export function CandidateTable({
  ref,
  lane,
  fill,
  master,
  listed,
  courseList,
  highlightedMarker,
  sort,
  dir,
  survey,
  onSort,
  onPickSurvey,
  onToggle,
}: CandidateTableProps) {
  const t = useMessages();
  const toChoose = listed.filter((l) => !l.fixed).length;
  const filled = fill && laneFill(fill, t);
  const { ref: surveyHeaderRef, width: surveyHeaderWidth } = useElementSize<HTMLDivElement>();
  // The values of the survey column take 3rem.
  const surveyColumn: CSSProperties & Record<"--survey-column", string> = { "--survey-column": `max(3rem, ${surveyHeaderWidth}px)` };
  return (
    // The rows follow the width of the list, which is narrow on phones and beside the year on a small window.
    <section ref={ref} style={surveyColumn} className="@container">
      {/* On phones the study periods scroll away, so this heading also says how full the study period is. */}
      <div className={cn(ROW, "sticky top-0 z-20 items-end border-b bg-background px-2.5 py-2")}>
        <h2 className="col-span-2 text-xl font-semibold">
          {laneLabel(lane, t)}{" "}
          <span className="hidden text-base font-normal text-muted-foreground md:inline">{t.planner.toChooseFrom(toChoose)}</span>
          {filled && (
            <span
              className={cn(
                "text-sm whitespace-nowrap tabular-nums md:hidden",
                filled.overfull ? "font-semibold text-grade-u" : "font-normal text-muted-foreground",
              )}
            >
              {filled.text}
            </span>
          )}
        </h2>
        <SortHeader sortKey="passRate" label={t.list.columns.passRate} sort={sort} dir={dir} onSort={onSort} className={HEADER}>
          <span className="hidden @xl:inline-flex">
            <MetricInfo metric="passRate" name={t.list.columns.passRate.toLowerCase()} />
          </span>
        </SortHeader>
        <SortHeader
          ref={surveyHeaderRef}
          sortKey={surveySortKey(survey)}
          label={t.survey.questions[survey].short}
          sort={sort}
          dir={dir}
          onSort={onSort}
          // Sized by its content, which sets the column's width.
          className={cn(HEADER, "w-max justify-self-end")}
        >
          <SurveyColumnPicker question={survey} onPick={onPickSurvey} />
        </SortHeader>
      </div>
      {/* A new list for each lane and order. The browser would else follow a course to its new place in the list. */}
      <ul key={`${lane}.${sort}.${dir}`}>
        {listed.map((listedRound) => (
          <Candidate
            key={listedRound.round.key}
            {...listedRound}
            survey={survey}
            lane={lane}
            master={master}
            courseList={courseList}
            highlightedMarker={highlightedMarker}
            onToggle={() => onToggle(listedRound.round)}
          />
        ))}
      </ul>
      {toChoose === 0 && (
        <p className="px-2.5 py-6 text-muted-foreground">{listed.length > 0 ? t.planner.allInYear : t.planner.noCoursesInPeriod}</p>
      )}
    </section>
  );
}

/** The warning in words. */
const warningText = (warning: RoundWarning, t: Messages) =>
  warning.kind === "sameLectures" ? t.planner.sameLectures(warning.name, warning.fixed) : t.planner.exclusive(warning.name);

/** Opens in a new tab, with an arrow that says so. */
function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
      {children}
      <ArrowUpRightIcon className="ml-0.5 inline size-3.5 align-[-0.125em] text-muted-foreground" />
    </a>
  );
}

/**
 * Links to the course page, or to the syllabus on chalmers.se for a course without results. A course only an upcoming
 * master's programme's course list names has no syllabus yet, so it links to that list. A round of several courses
 * has no one page.
 */
function CourseLink({ round, courseList }: { round: PlannerRound; courseList: string | null }) {
  const t = useMessages();
  const [code, ...others] = round.codes;
  if (round.pending) return courseList ? <ExternalLink href={courseList}>{round.name}</ExternalLink> : <>{round.name}</>;
  if (!code || others.length > 0) return <>{round.name}</>;
  if (round.stats) {
    return (
      <Link to="/course/$code" params={{ code }} className="hover:underline">
        {round.name}
      </Link>
    );
  }
  return <ExternalLink href={t.chalmers.syllabus(code)}>{round.name}</ExternalLink>;
}

/** Says that every student takes the round, in place of the button that adds a course to the year. */
function Locked({ name }: { name: string }) {
  const t = useMessages();
  const label = t.planner.inProgrammePlan(name);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={label} className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground">
          <LockIcon className="size-4" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Highlights a timetable block that clashes with a planned course, naming the course on hover or tap. */
function ClashBlock({ label, message }: { label: string; message: string }) {
  const canHover = useCanHover();
  const style = "font-medium text-grade-u underline decoration-dotted underline-offset-2";
  if (!canHover) {
    return (
      <Popover>
        <PopoverTrigger type="button" className={style}>
          {label}
        </PopoverTrigger>
        <PopoverContent collisionPadding={8} className="w-auto max-w-xs text-xs">
          {message}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={cn(style, "cursor-default")}>
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent>{message}</TooltipContent>
    </Tooltip>
  );
}

interface CandidateProps extends ListedRound {
  /** The course survey question the list shows. */
  survey: Question;
  /** The lane the list shows. */
  lane: Lane;
  master: string | undefined;
  courseList: string | null;
  highlightedMarker: number | null;
  onToggle: () => void;
}

function Candidate(props: CandidateProps) {
  const {
    round,
    survey,
    lane,
    master,
    courseList,
    highlightedMarker,
    fixed,
    picked,
    elsewhere,
    warnings,
    picks,
    marks,
    admission,
    onToggle,
  } = props;
  const t = useMessages();
  const canHover = useCanHover();
  const { requirement, stats } = round;
  const inOtherYear = Boolean(elsewhere?.year);
  const clash = warnings.find((w) => w.kind === "sameLectures");
  const otherWarnings = warnings.filter((w) => w.kind !== "sameLectures");
  const dimmedByRule =
    highlightedMarker !== null &&
    !picks.some((p) => p.marker === highlightedMarker) &&
    !marks.some((m) => m.marker === highlightedMarker) &&
    !admission.some((a) => a.marker === highlightedMarker);
  // A round over several study periods gives only part of its credits in the one listed.
  const creditsText = round.pending
    ? t.planner.creditsNotKnown
    : lane !== UNSCHEDULED && round.periods.length > 1
      ? t.planner.creditsIn(round.credits, round.periodCredits[round.periods.indexOf(lane)] ?? 0, t.periods([lane]))
      : t.credits(round.credits);
  const blockNode =
    round.block &&
    (clash ? (
      <ClashBlock label={t.planner.block(round.block)} message={t.planner.sameLectures(clash.name, clash.fixed)} />
    ) : (
      t.planner.block(round.block)
    ));
  const detailParts = [
    // A course only a course list names has a made-up code.
    !round.pending && round.codes.join(", "),
    creditsText,
    blockNode,
    round.seats && t.planner.seats(round.seats),
    requirement.kind !== "elective" && requirement.kind !== "compulsoryElective" && t.requirement(requirement),
    round.preliminary && t.planner.preliminary,
  ].filter((part): part is Exclude<typeof part, false | "" | null | undefined> => Boolean(part));
  return (
    <li
      className={cn(
        ROW,
        "gap-y-0.5 border-b px-2.5 py-2.5 transition-opacity",
        (picked || fixed) && "bg-row-hover",
        elsewhere && "text-muted-foreground",
        dimmedByRule && "opacity-25",
      )}
    >
      <div className={cn(BESIDE_COURSE, "col-start-1")}>
        {fixed ? (
          <Locked name={round.name} />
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
      <div className="col-start-2 row-start-1 min-w-0 text-sm leading-snug wrap-break-word @xl:self-end @xl:text-base">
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
      <div className="col-start-2 col-end-5 row-start-2 flex min-w-0 flex-col gap-0.5 self-start @xl:col-end-3">
        <span className="text-xs text-muted-foreground">
          {detailParts.map((part, index) => (
            <span key={index}>
              {index > 0 && " · "}
              {part}
            </span>
          ))}
        </span>
        {otherWarnings.map((warning) => {
          const text = warningText(warning, t);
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
