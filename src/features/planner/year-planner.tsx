import { useState } from "react";
import { flip, surveySortKey, type Catalog } from "@/domain/catalog";
import type { Question } from "@/domain/evaluation";
import { togglePick, UNSCHEDULED, yearView, type PlannerRound, type PlannerSortKey } from "@/domain/planner";
import type { PlannerAction, PlannerSearch } from "@/domain/planner-state";
import type { Clause, PublishedEligibility } from "@/domain/eligibility";
import type { StudyPick, StudyYear } from "@/domain/programme-plans";
import { useMessages } from "@/hooks/use-messages";
import { useScrollBack } from "@/hooks/use-scroll-back";
import { AdmissionRule } from "./admission";
import { CandidateTable } from "./candidate-table";
import { DegreeRule, PickRule } from "./degree-marks";
import { PeriodCard } from "./period-card";
import { YEAR_LAYOUT } from "./year-layout";

interface YearPlannerProps {
  /** Every year of study of the degree. */
  years: readonly StudyYear[];
  /** The year of study to fill. */
  current: StudyYear;
  track: string | undefined;
  search: PlannerSearch;
  /** The round keys picked in the current year. */
  pickedKeys: readonly string[];
  /** The picks of the other years of study. */
  otherPicks: readonly StudyPick[];
  /** The course list of the upcoming master's programme the year belongs to, which its new courses link to. */
  courseList: string | null;
  /** What admission to the degree's master's programme asks of the first three years, when the guide names courses for it. */
  admission: { master: string; clauses: readonly Clause[]; names: PublishedEligibility["names"] } | undefined;
  catalog: Catalog;
  dispatch: (action: PlannerAction) => void;
}

/**
 * A year of a programme to fill: the study periods with what every student takes already in them, and the courses
 * of one study period at a time, those every student takes locked among those to choose between.
 */
export function YearPlanner(props: YearPlannerProps) {
  const { years, current, track, search, pickedKeys, otherPicks, courseList, admission, catalog, dispatch } = props;
  const t = useMessages();
  const { ref: listRef, scrollBack } = useScrollBack<HTMLElement>();
  const view = yearView({
    years,
    current,
    track,
    pickedKeys,
    otherPicks,
    period: search.period,
    sort: search.sort,
    dir: search.dir,
    survey: search.survey,
    stats: catalog.byCode,
    ruleNames: t.ruleNames(catalog.plans.ruleNames),
    admission: admission?.clauses,
  });
  const { candidates, picked, laneCards, lane, sort, dir, survey, listed, planned, pendingCourses, pickRules, degreeRules, offered } = view;
  const { admissionRules } = view;
  const [hoveredMarker, setHoveredMarker] = useState<number | null>(null);
  if (!lane) return <p className="text-muted-foreground">{t.planner.noCoursesThisYear}</p>;

  const checklist = [
    ...pickRules.map(({ pick, marker, progress }) => ({
      key: `pick-${pick.id}`,
      marker,
      done: progress.done,
      render: (onHighlight: (active: boolean) => void) => (
        <PickRule pick={pick} marker={marker} progress={progress} onHighlight={onHighlight} />
      ),
    })),
    ...degreeRules.map((rule) => ({
      key: `degree-${rule.marker}`,
      marker: rule.marker,
      done: rule.done,
      render: (onHighlight: (active: boolean) => void) => <DegreeRule rule={rule} offered={offered} onHighlight={onHighlight} />,
    })),
    ...(admission
      ? admissionRules.map((rule) => ({
          key: `admission-${rule.marker}`,
          marker: rule.marker,
          done: rule.met,
          render: (onHighlight: (active: boolean) => void) => (
            <AdmissionRule rule={rule} master={admission.master} names={admission.names} onHighlight={onHighlight} />
          ),
        }))
      : []),
  ].toSorted((a, b) => Number(a.done) - Number(b.done));
  const highlightedMarker = checklist.some((item) => item.marker === hoveredMarker) ? hoveredMarker : null;

  /** Lists other courses, or the same in another order, from the top. */
  const showList = (changes: Extract<PlannerAction, { type: "view" }>["changes"]) => {
    dispatch({ type: "view", changes });
    scrollBack();
  };
  // The active column flips its order. Another column starts in its own default order.
  const sortBy = (key: PlannerSortKey) => showList({ sort: key, dir: key === sort ? flip(dir) : undefined });
  const pickSurvey = (question: Question) =>
    showList({ sort: surveySortKey(question), dir: undefined, survey: question === "overall" ? undefined : question });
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
    <div className={YEAR_LAYOUT}>
      {/* Stays in view beside a long list, and scrolls on its own when it is taller than the screen. */}
      <section
        aria-label={t.planner.yourYear}
        className="flex [scrollbar-width:thin] flex-col gap-2 md:sticky md:top-0 md:max-h-svh md:self-start md:overflow-y-auto md:pb-4"
      >
        <YearTotal
          key={`${current.plan.code}.${current.year}`}
          total={t.planner.inYourYear(planned, pendingCourses)}
          pickedKeys={pickedKeys}
          onSetPicks={setPicks}
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
          {laneCards.map((card) => (
            <PeriodCard
              key={card.lane}
              {...card}
              active={card.lane === lane}
              onFocus={() => showList({ period: card.lane })}
              onRemove={toggle}
              // The courses without a study period are often many, with long names.
              className={card.lane === UNSCHEDULED ? "col-span-full" : undefined}
            />
          ))}
        </div>
        {checklist.length > 0 && (
          <div className="flex flex-col gap-0.5 pt-1 text-sm">
            {checklist.map(({ key, marker, render }) => (
              <div key={key}>{render((active) => setHoveredMarker(active ? marker : null))}</div>
            ))}
          </div>
        )}
      </section>

      <CandidateTable
        ref={listRef}
        lane={lane}
        fill={laneCards.find((card) => card.lane === lane)}
        master={admission?.master}
        listed={listed}
        courseList={courseList}
        highlightedMarker={highlightedMarker}
        sort={sort}
        dir={dir}
        survey={survey}
        onSort={sortBy}
        onPickSurvey={pickSurvey}
        onToggle={toggle}
      />
    </div>
  );
}

interface YearTotalProps {
  /** The credits in the year, in words. */
  total: string;
  pickedKeys: readonly string[];
  onSetPicks: (keys: readonly string[]) => void;
}

/** The credits of the year, with a button that clears its picks, and then one in its place that takes them back. */
function YearTotal({ total, pickedKeys, onSetPicks }: YearTotalProps) {
  const t = useMessages();
  const [cleared, setCleared] = useState<readonly string[]>([]);
  const canUndo = pickedKeys.length === 0 && cleared.length > 0;
  const clear = () => {
    setCleared(pickedKeys);
    onSetPicks([]);
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground md:pt-4">
      <p role="status">
        {total}
        {canUndo && `. ${t.planner.picksCleared}`}
      </p>
      {(canUndo || pickedKeys.length > 0) && (
        <button
          type="button"
          onClick={canUndo ? () => onSetPicks(cleared) : clear}
          className="-my-2 py-2 underline underline-offset-2 hover:text-foreground"
        >
          {canUndo ? t.planner.undoClear : t.planner.clearPicks}
        </button>
      )}
    </div>
  );
}
