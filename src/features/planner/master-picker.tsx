import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { periodsThisYear, type Catalog } from "@/domain/catalog";
import { admissionTo, type AdmissionCheck, type AdmissionInput, type PublishedEligibility } from "@/domain/eligibility";
import { byName, otherNameOf } from "@/domain/names";
import { masterSummary, type Accreditation } from "@/domain/planner";
import {
  academicYearOf,
  trackKind,
  type PlanCourse,
  type ProgrammePlan,
  type StudyPeriod,
  type UpcomingMasters,
} from "@/domain/programme-plans";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { AdmissionRequirements } from "./admission";
import { ChalmersLink, Prerequisites, Specialisations } from "./master-details";

interface MasterPickerProps {
  programme: ProgrammePlan;
  /** The master's programmes that complete `programme`'s degree. */
  masters: readonly ProgrammePlan[];
  /** What each master's programme needs to complete the degree, by code. */
  accredited: ReadonlyMap<string, Accreditation>;
  /** Chalmers' eligibility guide, checked against `plan` for each master's programme. */
  guide: PublishedEligibility;
  plan: AdmissionInput;
  catalog: Catalog;
  onChoose: (code: string) => void;
}

/** The master's programmes a programme leads on to, each in short, to choose the fourth and fifth year from. */
export function MasterPicker({ programme, masters, accredited, guide, plan, catalog, onChoose }: MasterPickerProps) {
  const t = useMessages();
  const periodsOf = (code: string) => periodsThisYear(catalog, code);
  const options = masters.toSorted(byName).map((master) => ({
    master,
    summary: masterSummary(master),
    otherName: otherNameOf(catalog.programmes, master.code),
    accreditation: accredited.get(master.code) ?? { specialisations: [], courseList: null },
    admission: admissionTo(guide, master.code, undefined, plan),
    guide,
    masterStart: plan.masterStart,
    periodsOf,
  }));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{t.planner.chooseMaster}</h2>
        <p className="text-sm text-muted-foreground">{t.planner.mastersIntro(masters.length, programme.name)}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <li key={option.master.code}>
            <MasterOption {...option} onChoose={() => onChoose(option.master.code)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

interface MasterOptionProps {
  master: ProgrammePlan;
  summary: ReturnType<typeof masterSummary>;
  otherName: string | undefined;
  accreditation: Accreditation;
  admission: AdmissionCheck | undefined;
  guide: PublishedEligibility;
  masterStart: number;
  periodsOf: (code: string) => readonly StudyPeriod[];
  onChoose: () => void;
}

function CompulsoryCourse({ course }: { course: PlanCourse }) {
  const canHover = useCanHover();
  if (course.pending) {
    return <span className="text-muted-foreground">{course.name}</span>;
  }
  const chip = <span className="relative z-10 rounded bg-muted px-1.5 py-0.5 text-foreground/90 tabular-nums">{course.code}</span>;
  if (!canHover) return chip;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent>{course.name}</TooltipContent>
    </Tooltip>
  );
}

function MasterOption({
  master,
  summary,
  otherName,
  accreditation,
  admission,
  guide,
  masterStart,
  periodsOf,
  onChoose,
}: MasterOptionProps) {
  const t = useMessages();
  const { tracks, compulsory, compulsoryCredits, electives } = summary;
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
    <div className="relative flex h-full flex-col gap-3 rounded-xl border p-3.5 transition-colors has-[>div>button:hover]:border-primary has-[>div>button:hover]:bg-muted/40">
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={onChoose}
          className="flex flex-wrap items-baseline gap-x-2 text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          <span className="text-base leading-snug font-semibold">{master.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{[master.code, otherName].filter(Boolean).join(" · ")}</span>
        </button>
        <p className="text-xs text-muted-foreground">{facts}</p>
        <Specialisations names={accreditation.specialisations} className="mt-0.5 text-xs" />
      </div>

      {compulsory.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="mr-0.5 text-muted-foreground">{t.planner.compulsoryLabel}</span>
          {compulsory.map((course) => (
            <CompulsoryCourse key={course.code} course={course} />
          ))}
        </div>
      )}

      <div className="relative z-10 mt-auto flex flex-col gap-1.5 border-t pt-2.5 text-xs">
        {admission && <AdmissionRequirements check={admission} guide={guide} masterStart={masterStart} periodsOf={periodsOf} />}
        {master.prerequisites.length > 0 && <Prerequisites paragraphs={master.prerequisites}>{t.planner.prerequisites}</Prerequisites>}
        <ChalmersLink code={master.code} courseList={accreditation.courseList} className="self-start text-xs" />
      </div>
    </div>
  );
}

const linkClass = "text-foreground underline underline-offset-4";

function Note({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="flex gap-2 rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

interface MastersNotPublishedProps {
  /** The year the student's master's programme starts, as its first calendar year. */
  year: number;
  /** The academic year of the current plans. */
  shown: string;
  /** The master's programmes Chalmers has announced, shown instead of the current ones when it has. */
  upcoming: UpcomingMasters | null;
}

/**
 * Says where the master's programmes shown come from, since Chalmers has not published those of the student's fourth
 * year yet: its accreditation matrix and course lists of an upcoming year, or else this year's plans.
 */
export function MastersNotPublished({ year, shown, upcoming }: MastersNotPublishedProps) {
  const t = useMessages();
  const mastersLink = (
    <a href={t.chalmers.masters} target="_blank" rel="noreferrer" className={linkClass}>
      {t.planner.mastersOnChalmers}
    </a>
  );
  if (!upcoming) {
    return (
      <Note>
        {t.planner.mastersNotPublished(academicYearOf(year), shown)} {mastersLink}
      </Note>
    );
  }
  return (
    <Note>
      {t.planner.upcomingMasters(academicYearOf(year), upcoming.academicYear, shown)}{" "}
      <a href={upcoming.matrix} className={linkClass}>
        {t.planner.accreditationMatrix}
      </a>{" "}
      · {mastersLink}
    </Note>
  );
}
