import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, ExternalLinkIcon, InfoIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "cn";
import { SearchField } from "@/components/ui/primitives";
import type { Catalog } from "@/domain/catalog";
import { admissionTo, type PublishedEligibility } from "@/domain/eligibility";
import { otherNameOf, type InLanguage } from "@/domain/names";
import { masterSummary, NO_TRACK, searchProgrammes, type Accreditation } from "@/domain/planner";
import { academicYearOf, trackKind, type ProgrammePlan, type TrackKind, type UpcomingMasters } from "@/domain/programme-plans";
import { useIsPhone } from "@/hooks/use-dom";
import { useMessages } from "@/hooks/use-preferences";
import { AdmissionSummary } from "./admission";

/** A master's programme's prerequisites behind a disclosure, since they run to several lines. */
export function Prerequisites({
  paragraphs,
  children,
  className,
}: {
  paragraphs: readonly string[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={cn("group", className)}>
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" />
        {children}
      </summary>
      <div className="mt-1 flex max-w-prose flex-col gap-1">
        {paragraphs.map((paragraph, index) => (
          // The paragraphs never change order, and a short one such as "or" can repeat.
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </details>
  );
}

/** Links `children` to the course list of a programme, or shows them as text when the list has no courses of it. */
export function CourseListLink({
  code,
  listed,
  children,
  className,
}: {
  code: string;
  listed: Readonly<Record<string, unknown>>;
  children: ReactNode;
  className?: string;
}) {
  if (!Object.hasOwn(listed, code)) return <span className={className}>{children}</span>;
  return (
    <Link to="/" search={{ programme: code }} className={cn("underline-offset-4 hover:text-foreground hover:underline", className)}>
      {children}
    </Link>
  );
}

/** The programme's syllabus and plan on chalmers.se, or the course list of an upcoming master's programme. */
export function ChalmersLink({ code, courseList, className }: { code: string; courseList?: string | null; className?: string }) {
  const t = useMessages();
  return (
    <a
      href={courseList ?? t.chalmers.programme(code)}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline",
        className,
      )}
    >
      {courseList ? t.planner.courseList : "chalmers.se"}
      <ExternalLinkIcon className="size-3.5" />
    </a>
  );
}

/** Says that a master's programme leads to the degree only with one of certain specialisations. */
export function Specialisations({ names, className }: { names: readonly string[]; className?: string }) {
  const t = useMessages();
  return names.length > 0 ? <span className={cn("block text-muted-foreground", className)}>{t.planner.specialisations(names)}</span> : null;
}

/** The planner before a programme is picked: a search over every programme, by code or by name in either language. */
export function ProgrammeSearch({
  programmes,
  names,
  onOpen,
  onRemember,
}: {
  programmes: readonly ProgrammePlan[];
  names: Readonly<Record<string, InLanguage>>;
  onOpen: (code: string) => void;
  onRemember: (code: string) => void;
}) {
  const t = useMessages();
  const isPhone = useIsPhone();
  const [query, setQuery] = useState("");
  const matches = searchProgrammes(programmes, names, query);
  const [best] = matches;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t.layout.plannerHeading}</h1>
        <p className="text-muted-foreground">{t.planner.findProgramme}</p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (best) onOpen(best.code);
        }}
      >
        <SearchField
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={isPhone ? t.planner.shortSearchPlaceholder : t.planner.searchPlaceholder}
          aria-label={t.planner.searchProgrammes}
          enterKeyHint="go"
        />
      </form>
      {matches.length === 0 && <p className="py-6 text-center text-muted-foreground">{t.planner.noProgrammeMatches}</p>}
      <ul className="grid gap-1 sm:grid-cols-2">
        {matches.map((programme) => (
          <li key={programme.code}>
            <Link
              to="/planner"
              search={{ programme: programme.code }}
              onClick={() => onRemember(programme.code)}
              className="flex h-full flex-col rounded-md border px-3 py-2 hover:bg-muted/50"
            >
              <span className="font-medium">{programme.name}</span>
              <span className="text-sm text-muted-foreground">
                {[programme.code, otherNameOf(names, programme.code)].filter(Boolean).join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Choice({
  heading,
  hint,
  gridClass = "sm:grid-cols-2 lg:grid-cols-3",
  children,
}: {
  heading: string;
  hint: string;
  gridClass?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{heading}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className={cn("grid gap-2", gridClass)}>{children}</div>
    </section>
  );
}

function Option({ label, detail, disabled, onClick }: { label: string; detail?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors enabled:hover:border-primary enabled:hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="font-medium">{label}</span>
      {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
    </button>
  );
}

/** Asks which year the student started the programme in, since its plan and its master's programmes depend on it. */
export function StartChooser({ admitted, onChoose }: { admitted: readonly number[]; onChoose: (start: number) => void }) {
  const t = useMessages();
  return (
    <Choice heading={t.planner.chooseStart} hint={t.planner.chooseStartHint}>
      {admitted.toReversed().map((year) => (
        <Option key={year} label={t.planner.started(academicYearOf(year))} onClick={() => onChoose(year)} />
      ))}
    </Choice>
  );
}

/** Asks which track the student follows, or none. Tracks the degree cannot have come last, greyed out. */
export function TrackChooser({
  kind,
  planName,
  tracks,
  withoutDegree,
  onChoose,
}: {
  kind: TrackKind;
  planName: string;
  tracks: readonly string[];
  withoutDegree: readonly string[];
  onChoose: (track: string) => void;
}) {
  const t = useMessages();
  return (
    <Choice heading={t.planner.chooseTrack(kind)} hint={t.planner.chooseTrackHint(kind, planName)}>
      {tracks
        .filter((track) => !withoutDegree.includes(track))
        .map((track) => (
          <Option key={track} label={track} onClick={() => onChoose(track)} />
        ))}
      <Option label={t.planner.noTrack(kind)} detail={t.planner.everyTrack} onClick={() => onChoose(NO_TRACK)} />
      {withoutDegree.map((track) => (
        <Option key={track} label={track} detail={t.planner.withoutDegree} disabled onClick={() => onChoose(track)} />
      ))}
    </Choice>
  );
}

/** The master's programmes a programme leads on to, each in short, to choose the fourth and fifth year from. */
export function MasterPicker({
  programme,
  masters,
  accredited,
  guide,
  plan,
  catalog,
  onChoose,
}: {
  programme: ProgrammePlan;
  masters: readonly ProgrammePlan[];
  accredited: ReadonlyMap<string, Accreditation>;
  guide: PublishedEligibility;
  plan: Parameters<typeof admissionTo>[3];
  catalog: Catalog;
  onChoose: (code: string) => void;
}) {
  const t = useMessages();
  return (
    <Choice heading={t.planner.chooseMaster} hint={t.planner.mastersIntro(masters.length, programme.name)} gridClass="sm:grid-cols-2">
      {masters
        .toSorted((a, b) => a.name.localeCompare(b.name, "sv"))
        .map((master) => {
          const { tracks, compulsory, compulsoryCredits, electives } = masterSummary(master);
          const accreditation = accredited.get(master.code) ?? { specialisations: [], courseList: null };
          const admission = admissionTo(guide, master.code, undefined, plan);
          const compulsoryText =
            compulsoryCredits > 0
              ? t.planner.compulsoryCredits(compulsoryCredits)
              : compulsory.length > 0
                ? t.planner.compulsoryCourses(compulsory.length)
                : t.planner.nothingCompulsory;
          const facts = [
            tracks.length > 0 && t.planner.trackCount(trackKind(master.code), tracks.length),
            compulsoryText,
            t.planner.electives(electives),
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <div
              key={master.code}
              className="flex h-full flex-col rounded-xl border transition-colors has-[>button:hover]:border-primary has-[>button:hover]:bg-muted/50"
            >
              <button type="button" onClick={() => onChoose(master.code)} className="flex flex-1 flex-col gap-1 px-3 pt-2.5 pb-2 text-left">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{master.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {[master.code, otherNameOf(catalog.programmes, master.code)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-sm">{facts}</span>
                {compulsory.length > 0 && (
                  <span className="line-clamp-2 text-xs text-muted-foreground">{t.planner.compulsory(compulsory.map((c) => c.name))}</span>
                )}
                <Specialisations names={accreditation.specialisations} className="text-xs" />
                {admission && <AdmissionSummary check={admission} names={guide.names} className="text-xs" />}
              </button>
              <ChalmersLink code={master.code} courseList={accreditation.courseList} className="self-start px-3 pb-2 text-xs" />
              {master.prerequisites.length > 0 && (
                <Prerequisites paragraphs={master.prerequisites} className="px-3 pb-2.5 text-xs">
                  {t.planner.prerequisites}
                </Prerequisites>
              )}
            </div>
          );
        })}
    </Choice>
  );
}

/** Says where the master's programmes shown come from when Chalmers has not published those of the student's fourth year yet. */
export function MastersNotPublished({ year, shown, upcoming }: { year: number; shown: string; upcoming: UpcomingMasters | null }) {
  const t = useMessages();
  const linkClass = "text-foreground underline underline-offset-4";
  const mastersLink = (
    <a href={t.chalmers.masters} target="_blank" rel="noreferrer" className={linkClass}>
      {t.planner.mastersOnChalmers}
    </a>
  );
  return (
    <p role="note" className="flex gap-2 rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" />
      <span>
        {upcoming ? (
          <>
            {t.planner.upcomingMasters(academicYearOf(year), upcoming.academicYear, shown)}{" "}
            <a href={upcoming.matrix} className={linkClass}>
              {t.planner.accreditationMatrix}
            </a>{" "}
            · {mastersLink}
          </>
        ) : (
          <>
            {t.planner.mastersNotPublished(academicYearOf(year), shown)} {mastersLink}
          </>
        )}
      </span>
    </p>
  );
}
