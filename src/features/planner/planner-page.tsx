import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeftIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { Button, NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/primitives";
import { ToggleGroup, ToggleItem } from "@/components/ui/toggle";
import { catalogQuery, eligibilityQuery, plansQuery } from "@/data/queries";
import { periodsThisYear } from "@/domain/catalog";
import { admissionTo } from "@/domain/eligibility";
import { NO_TRACK, plannerCohort, plannerStep, resolvePlanner, withLastProgramme, type PlannerAction } from "@/domain/planner";
import { academicYearOf, MASTER_START_YEAR } from "@/domain/programme-plans";
import { useLanguage, useMessages, usePlannerMemory } from "@/hooks/use-preferences";
import { AdmissionDetails } from "./admission";
import {
  ChalmersLink,
  CourseListLink,
  MasterPicker,
  MastersNotPublished,
  Prerequisites,
  ProgrammeSearch,
  Specialisations,
  StartChooser,
  TrackChooser,
} from "./pickers";
import { YearPlanner } from "./year-planner";

const route = getRouteApi("/planner");

export function PlannerPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const language = useLanguage();
  const t = useMessages();
  const { data: catalog } = useSuspenseQuery(catalogQuery(language));
  const { memory, remember } = usePlannerMemory();
  const cohort = plannerCohort(catalog.plans, search, memory);
  const { data: plans } = useSuspenseQuery(plansQuery(language, cohort.start));
  const { data: masterPlans } = useSuspenseQuery(plansQuery(language, cohort.masterPlans));
  const { data: guide } = useSuspenseQuery(eligibilityQuery);
  const state = resolvePlanner({ search, memory, cohort, plans, masterPlans, names: catalog.programmes });

  const rememberProgramme = (code: string) => remember(withLastProgramme(code));
  if (state.kind === "search") {
    return (
      <ProgrammeSearch
        programmes={state.programmes}
        names={state.names}
        onRemember={rememberProgramme}
        onOpen={(code) => {
          rememberProgramme(code);
          void navigate({ to: "/planner", search: { programme: code } });
        }}
      />
    );
  }

  const dispatch = (action: PlannerAction) => {
    const step = plannerStep(state, action);
    // The link changes first so the page keeps focus and does not flash its skeleton while memory updates.
    void navigate({ search: (prev) => ({ ...prev, ...step.search }), replace: true, resetScroll: false }).then(
      () => step.remember && remember(step.remember),
    );
  };

  const { programme, otherName, masters, master, masterAccreditation, years, choosingMaster, current } = state;
  const { tracks, tracksWithoutDegree, track, trackKind, choosingTrack, choosingStart } = state;
  const plan = { programme: programme.code, masterStart: cohort.masterStart, years, picks: state.picks, track: state.programmeTrack };
  const admission = master && admissionTo(guide, master.code, state.masterTrack, plan);
  const admissionRules =
    master && admission?.eligibility.kind === "courses"
      ? { master: master.code, clauses: admission.eligibility.clauses, names: guide.names }
      : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 self-start" asChild>
          <Link to="/planner">
            <ArrowLeftIcon />
            {t.allProgrammes}
          </Link>
        </Button>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold">{programme.name}</h1>
          <CourseListLink code={programme.code} listed={catalog.listedProgrammes} className="text-muted-foreground">
            {[programme.code, otherName].filter(Boolean).join(" · ")}
          </CourseListLink>
          <ChalmersLink code={programme.code} />
        </div>
        {master && (
          <p className="text-muted-foreground">
            {t.planner.mastersYears}{" "}
            <CourseListLink code={master.code} listed={catalog.listedProgrammes}>
              <span className="font-medium text-foreground">{master.name}</span> · {master.code}
            </CourseListLink>{" "}
            <ChalmersLink code={master.code} courseList={masterAccreditation?.courseList} />
          </p>
        )}
        {masterAccreditation && <Specialisations names={masterAccreditation.specialisations} className="text-sm" />}
        {admission && (
          <AdmissionDetails
            check={admission}
            guide={guide}
            programmeName={programme.name}
            masterStart={cohort.masterStart}
            periodsOf={(code) => periodsThisYear(catalog, code)}
          />
        )}
        {master && master.prerequisites.length > 0 && (
          <Prerequisites paragraphs={master.prerequisites} className="text-sm">
            {t.planner.prerequisitesOf(master.code)}
          </Prerequisites>
        )}
      </div>

      {choosingStart ? (
        <StartChooser admitted={cohort.admitted} onChoose={(start) => dispatch({ type: "showStart", start })} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {cohort.admitted.length > 1 && (
              <NativeSelect
                aria-label={t.planner.startYear}
                value={String(cohort.start)}
                onChange={(event) => dispatch({ type: "showStart", start: Number(event.target.value) })}
              >
                {cohort.admitted.toReversed().map((year) => (
                  <NativeSelectOption key={year} value={String(year)}>
                    {t.planner.started(academicYearOf(year))}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup
                type="single"
                variant="outline"
                value={choosingMaster || !current ? "" : String(current.number)}
                onValueChange={(value) => value && dispatch({ type: "showYear", year: Number(value) })}
                aria-label={t.planner.yearOfStudy}
              >
                {years.map(({ number }) => (
                  <ToggleItem key={number} value={String(number)}>
                    {t.planner.year(number)}
                  </ToggleItem>
                ))}
              </ToggleGroup>
              {masters.length > 0 &&
                (master ? (
                  <Button variant="ghost" onClick={() => dispatch({ type: "chooseMaster", master: undefined })}>
                    <RepeatIcon />
                    {t.planner.changeMaster}
                  </Button>
                ) : (
                  <Button
                    variant={choosingMaster ? "default" : "outline"}
                    aria-pressed={choosingMaster}
                    onClick={() => dispatch({ type: "showYear", year: MASTER_START_YEAR })}
                    className={choosingMaster ? undefined : "border-dashed"}
                  >
                    <PlusIcon />
                    {t.planner.addMaster}
                  </Button>
                ))}
            </div>
            {tracks.length > 0 && !choosingTrack && (
              <NativeSelect
                aria-label={t.planner.trackLabel(trackKind)}
                value={track ?? NO_TRACK}
                onChange={(event) => dispatch({ type: "showTrack", track: event.target.value })}
              >
                <NativeSelectOption value={NO_TRACK}>{t.planner.noTrack(trackKind)}</NativeSelectOption>
                {tracks
                  .filter((name) => !tracksWithoutDegree.includes(name))
                  .map((name) => (
                    <NativeSelectOption key={name} value={name}>
                      {name}
                    </NativeSelectOption>
                  ))}
                {tracksWithoutDegree.length > 0 && (
                  <NativeSelectOptGroup label={t.planner.withoutDegree}>
                    {tracksWithoutDegree.map((name) => (
                      <NativeSelectOption key={name} value={name} disabled className="text-muted-foreground">
                        {name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelectOptGroup>
                )}
              </NativeSelect>
            )}
          </div>

          {state.showsMasters && !cohort.mastersPublished && (
            <MastersNotPublished year={cohort.masterStart} shown={catalog.plans.academicYear} upcoming={cohort.upcomingMasters} />
          )}

          {choosingMaster ? (
            <MasterPicker
              programme={programme}
              masters={masters}
              accredited={state.accredited}
              guide={guide}
              plan={plan}
              catalog={catalog}
              onChoose={(code) => dispatch({ type: "chooseMaster", master: code })}
            />
          ) : current === undefined ? (
            <p className="text-muted-foreground">{t.planner.noCourses}</p>
          ) : choosingTrack ? (
            <TrackChooser
              kind={trackKind}
              planName={current.plan.name}
              tracks={tracks}
              withoutDegree={tracksWithoutDegree}
              onChoose={(next) => dispatch({ type: "showTrack", track: next })}
            />
          ) : (
            <YearPlanner state={state} current={current} admission={admissionRules} catalog={catalog} dispatch={dispatch} />
          )}
        </>
      )}
    </div>
  );
}
