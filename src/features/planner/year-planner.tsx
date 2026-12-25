import { LockIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { flip, surveySortKey, type Catalog } from "@/domain/catalog";
import type { Clause, PublishedEligibility } from "@/domain/eligibility";
import type { Question } from "@/domain/evaluation";
import {
  PERIOD_CREDITS,
  togglePick,
  UNSCHEDULED,
  yearView,
  type Lane,
  type PlannerAction,
  type PlannerRound,
  type PlannerSortKey,
  type PlanState,
} from "@/domain/planner";
import type { StudyYear } from "@/domain/programme-plans";
import { useMessages } from "@/hooks/use-preferences";
import type { Messages } from "@/lib/i18n/messages";
import { AdmissionRule } from "./admission";
import { CandidateTable } from "./candidate-table";
import { DegreeRule, PickRule } from "./degree-marks";

const laneLabel = (lane: Lane, t: Messages) => (lane === UNSCHEDULED ? t.planner.notScheduled : t.periods([lane]));

function laneFill(
  { fixed, picked, credits }: { fixed: readonly PlannerRound[]; picked: readonly PlannerRound[]; credits: number | null },
  t: Messages,
) {
  if (credits === null) return { text: t.courses(fixed.length + picked.length), overfull: false };
  const overfull = credits > PERIOD_CREDITS;
  const pace = overfull ? ` (${t.format.percent(credits / PERIOD_CREDITS)})` : "";
  return { text: `${t.of(t.format.number(credits), t.credits(PERIOD_CREDITS))}${pace}`, overfull };
}

/**
 * A year of a programme to fill: the study periods with what every student takes already in them, and the courses
 * of one study period at a time, those every student takes locked among those to choose between.
 */
export function YearPlanner({
  state,
  current,
  admission,
  catalog,
  dispatch,
}: {
  state: PlanState;
  current: StudyYear;
  admission: { master: string; clauses: readonly Clause[]; names: PublishedEligibility["names"] } | undefined;
  catalog: Catalog;
  dispatch: (action: PlannerAction) => void;
}) {
  const t = useMessages();
  const { search, pickedKeys } = state;
  const view = yearView({
    years: state.years,
    current,
    track: state.track,
    pickedKeys,
    otherPicks: state.otherPicks,
    period: search.period,
    sort: search.sort,
    dir: search.dir,
    survey: search.survey,
    stats: catalog.byCode,
    ruleNames: t.ruleNames(catalog.plans.ruleNames),
    admission: admission?.clauses,
  });
  const { candidates, picked, laneCards, lane, sort, dir, survey, listed, planned, pendingCourses, pickRules, degreeRules, offered } = view;
  if (!lane) return <p className="text-muted-foreground">{t.planner.noCoursesThisYear}</p>;

  const activeCard = laneCards.find((card) => card.lane === lane);
  const sortBy = (key: PlannerSortKey) => dispatch({ type: "view", changes: { sort: key, dir: key === sort ? flip(dir) : undefined } });
  const pickSurvey = (question: Question) =>
    dispatch({
      type: "view",
      changes: { sort: surveySortKey(question), dir: undefined, survey: question === "overall" ? undefined : question },
    });
  // Picking keeps the list on its lane, even once that study period is full.
  const setPicks = (keys: readonly string[]) => dispatch({ type: "setPicks", keys, period: lane });
  const toggle = (round: PlannerRound) =>
    setPicks(
      togglePick(
        picked.map((r) => r.key),
        round,
        candidates,
      ),
    );

  return (
    <>
      <section
        aria-label={t.planner.yourYear}
        className="z-20 -mx-4 flex flex-col gap-3 border-b bg-background px-4 pt-1 pb-3 sm:sticky sm:top-0"
      >
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {laneCards.map((card) => (
            <PeriodCard
              key={card.lane}
              {...card}
              active={card.lane === lane}
              onFocus={() => dispatch({ type: "view", changes: { period: card.lane } })}
              onRemove={toggle}
              // The courses without a study period are often many, with long names.
              className={card.lane === UNSCHEDULED ? "col-span-2" : undefined}
            />
          ))}
        </div>
        <div className="flex flex-col gap-1 text-sm">
          {/* Two rules a line where there is room, since what sticks here covers the list below. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(26rem,100%),1fr))] gap-x-8 gap-y-1">
            {pickRules.map(({ pick, marker, progress }) => (
              <PickRule key={pick.id} pick={pick} marker={marker} progress={progress} />
            ))}
            {degreeRules.map((rule) => (
              <DegreeRule key={rule.marker} rule={rule} offered={offered} />
            ))}
            {admission &&
              view.admissionRules.map((rule) => (
                <AdmissionRule key={rule.marker} rule={rule} master={admission.master} names={admission.names} />
              ))}
          </div>
          <YearTotal
            key={`${current.plan.code}.${current.year}`}
            total={t.planner.inYourYear(planned, pendingCourses)}
            pickedKeys={pickedKeys}
            onSetPicks={setPicks}
          />
        </div>
      </section>

      <CandidateTable
        lane={lane}
        title={laneLabel(lane, t)}
        filled={activeCard && laneFill(activeCard, t)}
        master={admission?.master}
        listed={listed}
        courseList={state.courseList}
        sort={sort}
        dir={dir}
        survey={survey}
        onSort={sortBy}
        onPickSurvey={pickSurvey}
        onToggle={toggle}
      />
    </>
  );
}

/** A study period of the year with what is in it, how full it is, and whether two of its courses share lecture times. */
function PeriodCard({
  lane,
  fixed,
  picked,
  credits,
  clashing,
  active,
  onFocus,
  onRemove,
  className,
}: {
  lane: Lane;
  fixed: readonly PlannerRound[];
  picked: readonly PlannerRound[];
  credits: number | null;
  clashing: boolean;
  active: boolean;
  onFocus: () => void;
  onRemove: (round: PlannerRound) => void;
  className?: string;
}) {
  const t = useMessages();
  const label = laneLabel(lane, t);
  const free = credits === null ? 0 : PERIOD_CREDITS - credits;
  const fill = laneFill({ fixed, picked, credits }, t);
  const span = (round: PlannerRound) => (
    <span className="ml-auto shrink-0 text-xs opacity-75">{round.periods.length > 1 && t.periods(round.periods)}</span>
  );
  return (
    <div
      className={cn(
        "relative flex flex-col gap-1.5 rounded-xl border-2 p-2.5 transition-colors",
        active ? "border-primary bg-card shadow-md" : "border-transparent bg-muted/60 hover:bg-muted",
        className,
      )}
    >
      <button
        type="button"
        onClick={onFocus}
        aria-pressed={active}
        aria-label={`${label}, ${fill.text}`}
        className="flex flex-col gap-1 text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-lg leading-none font-semibold">{label}</span>
          <span className={cn("text-right text-xs tabular-nums", fill.overfull ? "font-semibold text-grade-u" : "text-muted-foreground")}>
            {fill.text}
          </span>
        </span>
        {credits === null ? (
          <span className="text-xs text-muted-foreground">{t.planner.notScheduledHint}</span>
        ) : (
          <span className="h-1.5 overflow-hidden rounded-full bg-border">
            <span
              className={cn("block h-full rounded-full", fill.overfull ? "bg-grade-u" : "bg-primary")}
              style={{ width: `${Math.min(1, credits / PERIOD_CREDITS) * 100}%` }}
            />
          </span>
        )}
      </button>
      {fixed.map((round) => (
        <span key={round.key} className="pointer-events-none flex items-center gap-1.5 text-sm text-muted-foreground">
          <LockIcon className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{round.name}</span>
          {span(round)}
        </span>
      ))}
      {picked.map((round) => (
        <span
          key={round.key}
          className="pointer-events-none flex items-center gap-1.5 rounded-md bg-primary px-1.5 py-0.5 text-sm text-primary-foreground"
        >
          <span className="truncate">{round.name}</span>
          {span(round)}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRemove(round);
            }}
            aria-label={t.planner.remove(round.name)}
            className="pointer-events-auto relative z-10 -mr-0.5 shrink-0 opacity-70 after:absolute after:-inset-x-2.5 after:-inset-y-2 hover:opacity-100"
          >
            <XIcon className="size-3.5" />
          </button>
        </span>
      ))}
      {clashing && <span className="pointer-events-none text-xs font-medium text-grade-u">{t.planner.shareLectures}</span>}
      {free > 0 && (
        <span className="pointer-events-none rounded-md border border-dashed px-1.5 py-0.5 text-left text-sm text-muted-foreground">
          {t.planner.roomFor(free)}
        </span>
      )}
    </div>
  );
}

/** The credits of the year, with a button that clears its picks, and then one in its place that takes them back. */
function YearTotal({
  total,
  pickedKeys,
  onSetPicks,
}: {
  total: string;
  pickedKeys: readonly string[];
  onSetPicks: (keys: readonly string[]) => void;
}) {
  const t = useMessages();
  const [cleared, setCleared] = useState<readonly string[]>([]);
  const canUndo = pickedKeys.length === 0 && cleared.length > 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 text-muted-foreground">
      <p role="status">
        {total}
        {canUndo && `. ${t.planner.picksCleared}`}
      </p>
      {(canUndo || pickedKeys.length > 0) && (
        <button
          type="button"
          onClick={() => {
            if (canUndo) onSetPicks(cleared);
            else {
              setCleared(pickedKeys);
              onSetPicks([]);
            }
          }}
          className="-my-2 py-2 underline underline-offset-2 hover:text-foreground"
        >
          {canUndo ? t.planner.undoClear : t.planner.clearPicks}
        </button>
      )}
    </div>
  );
}
