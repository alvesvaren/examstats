import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { useDeferredValue, useMemo, useRef, type ReactNode } from "react";
import { Tip } from "@/components/ui/overlays";
import { Button, SearchField } from "@/components/ui/primitives";
import { Toggle, ToggleGroup, ToggleItem } from "@/components/ui/toggle";
import { catalogQuery } from "@/data/queries";
import {
  defaultSortDir,
  exactMatch,
  inScope,
  matchExaminers,
  matchProgrammes,
  queryCourses,
  queryNewCourses,
  surveyColumn,
  surveySortKey,
  type SortKey,
} from "@/domain/catalog";
import type { Question } from "@/domain/evaluation";
import { REGULAR_PERIODS } from "@/domain/programme-plans";
import { useElementSize, useIsPhone } from "@/hooks/use-dom";
import { useLanguage, useMessages } from "@/hooks/use-preferences";
import { useSearchText } from "@/hooks/use-search-text";
import { CourseTable } from "./course-table";
import { inScopeOf, type ListSearch } from "./list-search";

const route = getRouteApi("/");
const DEFAULT_SORT: SortKey = "attemptsPerYear";
const EXAMINER_SUGGESTIONS = 3;
/** Typing shows at once. The URL, and the list that follows it, update when typing pauses. */
const SEARCH_DELAY_MS = 150;

export function CourseListPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const language = useLanguage();
  const isPhone = useIsPhone();
  const t = useMessages();
  const { data: snapshot } = useSuspenseQuery(catalogQuery(language));
  const { ref: filtersRef, height: filtersHeight } = useElementSize<HTMLDivElement>();
  const resultsRef = useRef<HTMLDivElement>(null);

  const { sort = DEFAULT_SORT, dir = "desc", programme, examiner, periods, large, q = "" } = search;
  // A new list renders in the background so typing stays responsive while filtering stays memoized.
  const query = useDeferredValue(q);
  const { active, newCourses, ended } = useMemo(() => {
    const filters = { q: query, programme, examiner, periods, large, sort, dir };
    return { ...queryCourses(snapshot.courses, filters), newCourses: queryNewCourses(snapshot.newCourses, filters) };
  }, [snapshot.courses, snapshot.newCourses, query, programme, examiner, periods, large, sort, dir]);

  const scoped = Boolean(programme ?? examiner);
  const programmeMatches = scoped ? [] : matchProgrammes(snapshot.listedProgrammes, query);
  const examinerMatches = scoped ? [] : matchExaminers(snapshot.examiners, query, EXAMINER_SUGGESTIONS);
  const survey = surveyColumn(sort, search.survey);
  const inThisScope = (course: Parameters<typeof inScope>[0]) => inScope(course, { programme, examiner });
  const scopeTotal = snapshot.courses.filter(inThisScope).length + snapshot.newCourses.filter(inThisScope).length;
  const maxAttempts = Math.max(...snapshot.courses.map((c) => c.attemptsPerYear));

  // A new filter or sort keeps the filters where they are and starts the list over just below them.
  const updateList = (changes: Partial<ListSearch>, replace = false) => {
    const top = resultsRef.current ? resultsRef.current.getBoundingClientRect().top + window.scrollY : Infinity;
    if (window.scrollY > top) window.scrollTo({ top });
    return navigate({ search: (prev) => ({ ...prev, ...changes }), replace, resetScroll: false });
  };
  const searchText = useSearchText(q, (text) => updateList({ q: text || undefined }, true), SEARCH_DELAY_MS);
  const submitSearch = async () => {
    await searchText.send();
    const match = exactMatch(snapshot, searchText.text);
    if (!match) return;
    if ("course" in match) await navigate({ to: "/course/$code", params: { code: match.course } });
    else await updateList(inScopeOf(match)(search));
  };
  const clearScope = () => updateList({ programme: undefined, examiner: undefined });
  const pickSurvey = (question: Question) => {
    const key = surveySortKey(question);
    void updateList({ sort: key, dir: defaultSortDir(key), survey: question === "overall" ? undefined : question }, true);
  };

  const periodLabel = t.list.runsIn(snapshot.plans.academicYear);

  return (
    <div className="flex flex-col gap-4">
      {!scoped && <h1 className="sr-only">{t.allCourses}</h1>}
      {programme && (
        <ScopeHeading title={snapshot.programmes[programme]?.name ?? programme} onClear={clearScope}>
          {programme} · {t.courses(scopeTotal)}
        </ScopeHeading>
      )}
      {examiner && (
        <ScopeHeading title={examiner} onClear={clearScope}>
          {t.list.examinerOfIn(scopeTotal, snapshot.plans.academicYear)}
        </ScopeHeading>
      )}
      {/* The negative margin cancels the padding the filters need when stuck, so the top of this box is where they stick. */}
      <div ref={resultsRef} className="-mt-2 flex flex-col gap-2">
        <div ref={filtersRef} className="sticky top-0 z-30 flex flex-wrap gap-2 bg-background py-2">
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              void submitSearch();
            }}
            className="min-w-60 flex-1"
          >
            <SearchField
              value={searchText.text}
              onChange={(event) => searchText.setText(event.target.value)}
              placeholder={isPhone ? t.list.shortSearchPlaceholder : t.list.searchPlaceholder}
              aria-label={t.list.search}
              enterKeyHint="search"
            />
          </form>
          <Tip content={periodLabel}>
            <ToggleGroup
              type="multiple"
              variant="outline"
              joined
              value={[...(periods ?? [])]}
              onValueChange={(values) => {
                const picked = REGULAR_PERIODS.filter((p) => values.includes(p));
                void updateList({ periods: picked.length ? picked : undefined }, true);
              }}
              aria-label={periodLabel}
            >
              {REGULAR_PERIODS.map((p) => (
                <ToggleItem key={p} value={p} className="h-10 px-3">
                  {p}
                </ToggleItem>
              ))}
            </ToggleGroup>
          </Tip>
          <Tip content={t.list.largeHint}>
            <Toggle
              variant="outline"
              pressed={large ?? false}
              onPressedChange={(pressed) => updateList({ large: pressed || undefined }, true)}
              // The tooltip's trigger would otherwise put its own state here.
              data-state={large ? "on" : "off"}
              className="h-10 px-3"
            >
              {t.list.large}
            </Toggle>
          </Tip>
        </div>

        {programmeMatches.length + examinerMatches.length > 0 && (
          <ul className="flex flex-col gap-1">
            {programmeMatches.map((match) => (
              <Suggestion key={match.code} scope={{ programme: match.code }} name={match.name}>
                {match.code} · {t.courses(snapshot.courses.filter((c) => c.programme === match.code).length)}
              </Suggestion>
            ))}
            {examinerMatches.map((match) => (
              <Suggestion key={match.name} scope={{ examiner: match.name }} name={match.name}>
                {t.list.examinerOf(match.courses)}
              </Suggestion>
            ))}
          </ul>
        )}

        {active.length + newCourses.length + ended.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10">
            <p className="text-muted-foreground">{t.list.noMatch}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {scoped && query && (
                <Button variant="outline" onClick={clearScope}>
                  {t.list.searchAll}
                </Button>
              )}
              {(periods || large) && (
                <Button variant="outline" onClick={() => updateList({ periods: undefined, large: undefined })}>
                  {t.list.clearFilters}
                </Button>
              )}
              {query && (
                <Button variant="outline" onClick={() => updateList({ q: undefined })}>
                  {t.list.clearSearch}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <CourseTable
            active={active}
            newCourses={newCourses}
            ended={ended}
            showEnded={search.ended ?? false}
            onToggleEnded={() =>
              navigate({ search: (prev) => ({ ...prev, ended: search.ended ? undefined : true }), replace: true, resetScroll: false })
            }
            sort={sort}
            dir={dir}
            onSortChange={(key, nextDir) => updateList({ sort: key, dir: nextDir }, true)}
            survey={survey}
            onPickSurvey={pickSurvey}
            query={query}
            programmes={snapshot.programmes}
            maxAttempts={maxAttempts}
            stickyTop={filtersHeight}
          />
        )}
      </div>
    </div>
  );
}

function ScopeHeading({ title, onClear, children }: { title: string; onClear: () => void; children: ReactNode }) {
  const t = useMessages();
  return (
    <div className="flex flex-col gap-2">
      <Button variant="ghost" size="sm" className="-ml-2 self-start" onClick={onClear}>
        <ArrowLeftIcon />
        {t.allCourses}
      </Button>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <span className="text-muted-foreground">{children}</span>
      </div>
    </div>
  );
}

function Suggestion({ scope, name, children }: { scope: Parameters<typeof inScopeOf>[0]; name: string; children: ReactNode }) {
  return (
    <li>
      <Link from="/" to="/" search={inScopeOf(scope)} className="flex items-baseline gap-3 rounded-md border px-3 py-2 hover:bg-muted/50">
        <span className="font-medium">{name}</span>
        <span className="text-sm text-muted-foreground">{children}</span>
      </Link>
    </li>
  );
}
