import { CheckIcon, ChevronRightIcon, ExternalLinkIcon, XIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  coursesOf,
  type AdmissionCheck,
  type Clause,
  type CourseRule,
  type GuideCourse,
  type OfferedCourse,
  type PublishedEligibility,
} from "@/domain/eligibility";
import type { Language } from "@/domain/names";
import type { MarkedAdmissionRule } from "@/domain/planner";
import { academicYearOf, type StudyPeriod } from "@/domain/programme-plans";
import { useLanguage } from "@/hooks/use-language";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import type { Messages } from "@/lib/i18n/en";
import { RuleMarker, RuleRow } from "./degree-marks";

type Names = PublishedEligibility["names"];
type CourseLabel = (course: GuideCourse) => string;

/** Course name in `language`: Chalmers' name, or else the guide's. */
function courseName(course: GuideCourse, names: Names, language: Language, preferredCodes: readonly string[] = course.codes) {
  const named = [...preferredCodes, ...course.codes].map((code) => names[code]).find((n) => n !== undefined);
  return named ? (language === "sv" ? named.swedishName : named.name) : course.name;
}

/**
 * Names a course of the guide in `language`: Chalmers' name, or else the guide's, with the codes of it that `planned`
 * holds, or else every code the guide gives it.
 */
const courseLabel =
  (names: Names, language: Language, planned: ReadonlySet<string>): CourseLabel =>
  (course) => {
    const inPlans = course.codes.filter((code) => planned.has(code));
    const shown = inPlans.length > 0 ? inPlans : course.codes;
    return `${courseName(course, names, language, shown)} (${shown.join("/")})`;
  };

/** A rule in words: a course, "A or B", "A and B", "2 of A; B; C", and the courses of an alternative in brackets. */
function ruleText(rule: CourseRule, label: CourseLabel, t: Messages): string {
  const words = t.planner.admission;
  const parts = (rules: readonly CourseRule[]) =>
    rules.map((r) => (r.kind === "all" ? `(${ruleText(r, label, t)})` : ruleText(r, label, t)));
  switch (rule.kind) {
    case "course":
      return label(rule);
    case "any":
      return words.either(parts(rule.of));
    case "all":
      return words.all(parts(rule.of));
    case "atLeast":
      return words.someOf(rule.count, parts(rule.of));
  }
}

/** The codes a student's plans hold or offer of a clause's courses. */
const plannedCodes = ({ held, late, offered, offeredLate }: Clause) =>
  new Set([...held, ...late, ...offered, ...offeredLate].map((c) => c.code));

/** Groups offered rounds by year of study, formatting their periods. */
const groupByYear = (rounds: readonly OfferedCourse[], t: Messages) =>
  [...Map.groupBy(rounds, (r) => r.year)].map(([year, inYear]) => ({
    year,
    periods: [...new Set(inYear.map((r) => t.periods(r.periods)))],
  }));

/** The words for the guide's clauses and courses in the language shown. */
function useAdmissionWords(names: Names) {
  const t = useMessages();
  const language = useLanguage();
  return {
    /** A clause in words, by the courses and codes the plans have when they can meet it. */
    clause: (clause: Clause) => ruleText(clause.withinPlans, courseLabel(names, language, plannedCodes(clause)), t),
    /** A course in words, by every code the guide gives it. */
    course: courseLabel(names, language, new Set()),
    /** Where the plans have some courses: each course's code, and the study periods of its rounds in each year of study. */
    places: (courses: readonly OfferedCourse[]) =>
      [...Map.groupBy(courses, (c) => c.code)].map(([code, rounds]) => t.planner.admission.courseIn(code, groupByYear(rounds, t))),
  };
}

/** Whether only a course outside the programme's plans meets a requirement, so no choice within the plan can. */
const isOutside = (clause: Clause) => clause.reach === "outside";

/** When a course runs: its rounds in the student's plans if any, otherwise this year's periods from the catalog. */
function courseSchedule(course: GuideCourse, clause: Clause, periodsOf: (code: string) => readonly StudyPeriod[], t: Messages) {
  const rounds = [...clause.held, ...clause.late, ...clause.offered, ...clause.offeredLate].filter((r) => course.codes.includes(r.code));
  if (rounds.length > 0) return t.planner.admission.whenInPlans(groupByYear(rounds, t));
  const running = course.codes.map((code) => ({ code, periods: periodsOf(code) })).find(({ periods }) => periods.length > 0);
  return running ? t.planner.admission.runsIn(running.code, t.periods(running.periods)) : t.planner.admission.notThisYear(course.codes[0]!);
}

/** A single course code with a tooltip showing its full name and when it runs. */
function RequirementCode({
  course,
  clause,
  names,
  periodsOf,
}: {
  course: GuideCourse;
  clause: Clause;
  names: Names;
  periodsOf: (code: string) => readonly StudyPeriod[];
}) {
  const t = useMessages();
  const language = useLanguage();
  const canHover = useCanHover();
  const planned = plannedCodes(clause);
  const inPlans = course.codes.filter((code) => planned.has(code));
  const shown = inPlans.length > 0 ? inPlans : course.codes;
  const codeText = shown.join("/");
  if (!canHover) return <span className="tabular-nums">{codeText}</span>;
  const name = courseName(course, names, language, shown);
  const when = courseSchedule(course, clause, periodsOf, t);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="tabular-nums underline decoration-current/40 decoration-dotted underline-offset-2">{codeText}</span>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground">{when}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** Compact code representation of a clause's rule for the summary line. */
function RuleCodes({
  rule,
  clause,
  names,
  periodsOf,
}: {
  rule: CourseRule;
  clause: Clause;
  names: Names;
  periodsOf: (code: string) => readonly StudyPeriod[];
}): ReactNode {
  const t = useMessages();
  switch (rule.kind) {
    case "course":
      return <RequirementCode course={rule} clause={clause} names={names} periodsOf={periodsOf} />;
    case "any":
      return rule.of.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && " / "}
          <RuleCodes rule={r} clause={clause} names={names} periodsOf={periodsOf} />
        </Fragment>
      ));
    case "all":
      return rule.of.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && " + "}
          <RuleCodes rule={r} clause={clause} names={names} periodsOf={periodsOf} />
        </Fragment>
      ));
    case "atLeast":
      return (
        <>
          {t.planner.admission.atLeastShort(rule.count)}{" "}
          {rule.of.map((r, i) => (
            <Fragment key={i}>
              {i > 0 && ", "}
              <RuleCodes rule={r} clause={clause} names={names} periodsOf={periodsOf} />
            </Fragment>
          ))}
        </>
      );
  }
}

/** Neutral check for met requirements, red cross for missing ones (readable without relying on green/red alone). */
function ClauseBadge({ clause, names, periodsOf }: { clause: Clause; names: Names; periodsOf: (code: string) => readonly StudyPeriod[] }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", clause.met ? "text-foreground" : "text-grade-u")}>
      {clause.met ? (
        <CheckIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      ) : (
        <XIcon className="size-3.5 shrink-0" aria-hidden />
      )}
      <span>
        <RuleCodes rule={clause.withinPlans} clause={clause} names={names} periodsOf={periodsOf} />
      </span>
    </span>
  );
}

interface AdmissionRequirementsProps {
  check: AdmissionCheck;
  guide: Pick<PublishedEligibility, "academicYear" | "source" | "names">;
  /** The calendar year the student's master's programme starts in. */
  masterStart: number;
  /** The study periods a course runs in this academic year, by its code. */
  periodsOf: (code: string) => readonly StudyPeriod[];
  className?: string;
}

/**
 * Compact, expandable admission requirements: hidden when compulsory courses suffice, otherwise an expandable
 * summary of required course codes with check/cross icons and hover tooltips, expanding to a full bullet list with
 * schedules, late-course warnings, and the eligibility guide link.
 */
export function AdmissionRequirements({ check, guide, masterStart, periodsOf, className }: AdmissionRequirementsProps) {
  const t = useMessages();
  const words = t.planner.admission;
  const { clause, course, places } = useAdmissionWords(guide.names);
  const { eligibility, recommended, corrections, fit } = check;

  if (eligibility.kind === "compulsory" && recommended.length === 0 && corrections.length === 0) return null;

  const guideLink = (
    <a
      href={guide.source}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-foreground underline-offset-4 hover:underline"
    >
      {words.guideShort(guide.academicYear)}
      <ExternalLinkIcon className="size-3" />
    </a>
  );

  if (eligibility.kind === "compulsory") {
    return (
      <div className={cn("flex max-w-prose flex-col gap-1 text-muted-foreground", className)}>
        {recommended.length > 0 && <p>{words.recommended(recommended.map(course))}</p>}
        {corrections.map(({ guide: line, corrected }) => (
          <p key={line} className="text-xs">
            {words.corrected(line, corrected)}
          </p>
        ))}
      </div>
    );
  }

  if (eligibility.kind === "regulations") {
    return (
      <p className={cn("text-muted-foreground", className)}>
        {words.summary.regulations} <span className="ml-1">{guideLink}</span>
      </p>
    );
  }

  if (eligibility.kind === "words") {
    return (
      <details className={cn("group max-w-prose", className)}>
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon className="size-3.5 shrink-0 transition-transform group-open:rotate-90" />
          <span>{words.summary.words}</span>
        </summary>
        <div className="mt-1.5 flex flex-col gap-1.5 pl-4 text-muted-foreground">
          <p className="whitespace-pre-line">{eligibility.text}</p>
          {fit === "earlier" && <p className="text-xs">{words.guideEarlier(academicYearOf(masterStart))}</p>}
          <p className="text-xs">{guideLink}</p>
        </div>
      </details>
    );
  }

  /** When each course of a requirement that the plans do not have runs this year. */
  const outsideRuns = (c: Clause) => {
    const planned = plannedCodes(c);
    const lines = coursesOf(c.rule)
      .filter(({ codes }) => !codes.some((code) => planned.has(code)))
      .map(({ codes }) => {
        const running = codes.map((code) => ({ code, periods: periodsOf(code) })).find(({ periods }) => periods.length > 0);
        return running ? words.runsIn(running.code, t.periods(running.periods)) : words.notThisYear(codes[0]!);
      });
    return [...new Set(lines)].join(" · ");
  };

  const hasOutside = eligibility.clauses.some((c) => !c.met && isOutside(c));
  const lateWarnings = eligibility.clauses.flatMap((c) =>
    c.met
      ? []
      : [
          ...c.late.map((late) => words.late(late.code, t.periods(late.periods))),
          ...(c.reach === "late" && c.late.length === 0 ? [words.onlyLateShort(places(c.offeredLate))] : []),
        ],
  );

  return (
    <div className={cn("flex max-w-prose flex-col gap-1", className)}>
      <details className="group">
        <summary className="flex w-fit cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-1">
            <ChevronRightIcon className="size-3.5 shrink-0 transition-transform group-open:rotate-90" />
            <span>{words.requires}</span>
          </span>
          {eligibility.clauses.map((c, index) => (
            <ClauseBadge key={index} clause={c} names={guide.names} periodsOf={periodsOf} />
          ))}
        </summary>
        <div className="mt-1.5 flex flex-col gap-1.5 pl-4">
          <ul className="flex flex-col gap-1.5">
            {eligibility.clauses.map((c, index) => {
              const schedule = c.met
                ? c.held.length > 0
                  ? places(c.held).join(" · ")
                  : null
                : isOutside(c)
                  ? `${words.outside} · ${outsideRuns(c)}`
                  : c.offered.length > 0
                    ? words.offeredIn(places(c.offered))
                    : c.offeredLate.length > 0
                      ? words.onlyLateShort(places(c.offeredLate))
                      : null;
              return (
                <li key={index} className="flex items-start gap-1.5">
                  {c.met ? (
                    <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  ) : (
                    <XIcon className="mt-0.5 size-3.5 shrink-0 text-grade-u" aria-hidden />
                  )}
                  <span className="min-w-0">
                    <span className={cn(c.met ? "text-muted-foreground" : "text-foreground")}>{clause(c)}</span>
                    {schedule && <span className="block text-xs text-muted-foreground">{schedule}</span>}
                    {c.late.map((late) => (
                      <span key={late.code} className="block text-xs text-grade-u">
                        {words.late(late.code, t.periods(late.periods))}
                      </span>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
          {hasOutside && <p className="text-xs text-muted-foreground">{words.outsideHint}</p>}
          {recommended.length > 0 && <p className="text-xs text-muted-foreground">{words.recommended(recommended.map(course))}</p>}
          {corrections.map(({ guide: line, corrected }) => (
            <p key={line} className="text-xs text-muted-foreground">
              {words.corrected(line, corrected)}
            </p>
          ))}
          {fit === "earlier" && <p className="text-xs text-muted-foreground">{words.guideEarlier(academicYearOf(masterStart))}</p>}
          <p className="text-xs text-muted-foreground">{guideLink}</p>
        </div>
      </details>
      {lateWarnings.length > 0 && (
        <div className="flex flex-col gap-0.5 pl-4 text-xs text-grade-u">
          {lateWarnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}
    </div>
  );
}

interface AdmissionRuleProps {
  rule: MarkedAdmissionRule;
  /** The master's programme's code. */
  master: string;
  names: Names;
  onHighlight?: (active: boolean) => void;
}

/** A requirement for admission to the master's programme as a rule of the year, and how far the plan goes towards it. */
export function AdmissionRule({ rule, master, names, onHighlight }: AdmissionRuleProps) {
  const t = useMessages();
  const words = t.planner.admission.rule;
  const { clause } = useAdmissionWords(names);
  const { marker, met, have, need } = rule;
  const text =
    rule.rule.kind === "course"
      ? words.course(clause(rule), master)
      : rule.rule.kind === "atLeast"
        ? words.someOf(rule.rule.count, master)
        : rule.rule.of.every((r) => r.kind === "course")
          ? words.oneOf(master)
          : words.alternatives(master);
  return (
    <RuleRow
      icon={<RuleMarker marker={marker} done={met} />}
      text={text}
      progress={t.of(t.format.number(have), t.format.count(need))}
      done={met}
      onHighlight={onHighlight}
    />
  );
}
