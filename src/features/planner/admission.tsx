import { ExternalLinkIcon } from "lucide-react";
import { cn } from "cn";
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
import { useLanguage, useMessages } from "@/hooks/use-preferences";
import type { Messages } from "@/lib/i18n/messages";
import { Met, RuleMarker, RuleRow } from "./degree-marks";

type Names = PublishedEligibility["names"];

/**
 * Names a course of the guide in `language`: Chalmers' name, or else the guide's, with the codes of it that `planned`
 * holds, or else every code the guide gives it.
 */
function courseLabel({ codes, name }: GuideCourse, names: Names, language: Language, planned?: ReadonlySet<string>) {
  const inPlans = planned ? codes.filter((code) => planned.has(code)) : [];
  const shown = inPlans.length > 0 ? inPlans : codes;
  const named = [...shown, ...codes].map((code) => names[code]).find((n) => n !== undefined);
  return `${named ? (language === "sv" ? named.swedishName : named.name) : name} (${shown.join("/")})`;
}

/** A rule in words: a course, "A or B", "A and B", "2 of A; B; C", and the courses of an alternative in brackets. */
function ruleText(rule: CourseRule, label: (c: GuideCourse) => string, t: Messages): string {
  const parts = (rules: readonly CourseRule[]) =>
    rules.map((r) => (r.kind === "all" ? `(${ruleText(r, label, t)})` : ruleText(r, label, t)));
  switch (rule.kind) {
    case "course":
      return label(rule);
    case "any":
      return t.format.either(parts(rule.of));
    case "all":
      return t.format.list(parts(rule.of));
    case "atLeast":
      return t.planner.admission.someOf(rule.count, parts(rule.of));
  }
}

const plannedCodes = ({ held, late, offered, offeredLate }: Clause) =>
  new Set([...held, ...late, ...offered, ...offeredLate].map((c) => c.code));

const clauseText = (clause: Clause, names: Names, language: Language, t: Messages) => {
  const planned = plannedCodes(clause);
  return ruleText(clause.withinPlans, (c) => courseLabel(c, names, language, planned), t);
};

const placesText = (courses: readonly OfferedCourse[], t: Messages) =>
  [...Map.groupBy(courses, (c) => c.code)].map(([code, rounds]) =>
    t.planner.admission.courseIn(
      code,
      [...Map.groupBy(rounds, (r) => r.year)].map(([year, inYear]) => ({ year, periods: inYear.map((r) => t.periods(r.periods)) })),
    ),
  );

const passes = ({ eligibility }: AdmissionCheck) =>
  eligibility.kind === "compulsory" || (eligibility.kind === "courses" && eligibility.met);
const missingOf = ({ eligibility }: AdmissionCheck) => (eligibility.kind === "courses" ? eligibility.clauses.filter((c) => !c.met) : []);
const isOutside = (clause: Clause) => clause.reach === "outside";

/** Green once met, red while the plans can meet more, muted when only courses outside them are missing or unchecked. */
const statusClass = (check: AdmissionCheck) =>
  passes(check) ? "font-medium text-met" : missingOf(check).some((c) => !isOutside(c)) ? "text-grade-u" : "text-muted-foreground";

/** Whether a student's plan meets the entry requirements of a master's programme, in a line for its card. */
export function AdmissionSummary({ check, names, className }: { check: AdmissionCheck; names: Names; className?: string }) {
  const t = useMessages();
  const language = useLanguage();
  const { summary } = t.planner.admission;
  const { eligibility } = check;
  const text =
    eligibility.kind !== "courses"
      ? summary[eligibility.kind]
      : eligibility.met
        ? summary.met
        : summary.missing(
            missingOf(check).map((c) => {
              const label = clauseText(c, names, language, t);
              return isOutside(c) ? summary.outside(label) : label;
            }),
          );
  return (
    <span className={cn("block", statusClass(check), className)}>
      {passes(check) && <Met />}
      {text}
    </span>
  );
}

/**
 * What admission to the chosen master's programme asks of the student's plan, by Chalmers' eligibility guide: whether
 * the plan meets it, what is missing and where the plans offer it, and when a course counts.
 */
export function AdmissionDetails({
  check,
  guide,
  programmeName,
  masterStart,
  periodsOf,
}: {
  check: AdmissionCheck;
  guide: Pick<PublishedEligibility, "academicYear" | "source" | "names">;
  programmeName: string;
  masterStart: number;
  periodsOf: (code: string) => readonly StudyPeriod[];
}) {
  const t = useMessages();
  const language = useLanguage();
  const words = t.planner.admission;
  const { eligibility, recommended, corrections, fit } = check;
  const missing = missingOf(check);
  const inPlans = missing.filter((c) => !isOutside(c));
  const outside = missing.filter(isOutside);
  const status = {
    compulsory: words.compulsory(programmeName),
    courses: missing.length === 0 ? words.met : inPlans.length > 0 ? words.missing : words.metInPlans,
    regulations: words.regulations,
    words: words.words,
  }[eligibility.kind];

  const runs = (c: Clause) => {
    const planned = plannedCodes(c);
    const lines = coursesOf(c.rule)
      .filter(({ codes }) => !codes.some((code) => planned.has(code)))
      .map(({ codes }) => {
        const running = codes.map((code) => ({ code, periods: periodsOf(code) })).find(({ periods }) => periods.length > 0);
        return running ? words.runsIn(running.code, t.periods(running.periods)) : words.notThisYear(codes[0]!);
      });
    return [...new Set(lines)].join(" · ");
  };

  return (
    <section aria-label={words.heading} className="flex max-w-prose flex-col gap-1 text-sm">
      <p className={statusClass(check)}>
        {passes(check) && <Met />}
        {status}
      </p>
      {eligibility.kind === "words" && <p className="whitespace-pre-line text-muted-foreground">{eligibility.text}</p>}
      {inPlans.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {inPlans.map((c) => {
            const text = clauseText(c, guide.names, language, t);
            return (
              <li key={text}>
                {text}
                {(c.offered.length > 0 || c.late.length === 0) && (
                  <span className="block text-xs text-muted-foreground">
                    {c.offered.length > 0 ? words.offeredIn(placesText(c.offered, t)) : words.onlyLate(placesText(c.offeredLate, t))}
                  </span>
                )}
                {c.late.map((late) => (
                  <span key={late.code} className="block text-xs text-grade-u">
                    {words.late(late.code, t.periods(late.periods))}
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {outside.length > 0 && (
        <div className="flex flex-col gap-1">
          <p>{words.outside}</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {outside.map((c) => {
              const text = clauseText(c, guide.names, language, t);
              return (
                <li key={text}>
                  {text}
                  <span className="block text-xs text-muted-foreground">{runs(c)}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">{words.outsideHint}</p>
        </div>
      )}
      {recommended.length > 0 && (
        <p className="text-muted-foreground">{words.recommended(recommended.map((c) => courseLabel(c, guide.names, language)))}</p>
      )}
      {corrections.map(({ guide: line, corrected }) => (
        <p key={line} className="text-xs text-muted-foreground">
          {words.corrected(line, corrected)}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        {words.deadline} {fit === "earlier" && words.guideEarlier(academicYearOf(masterStart))}{" "}
        <a
          href={guide.source}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-foreground underline-offset-4 hover:underline"
        >
          {words.guide(guide.academicYear)}
          <ExternalLinkIcon className="size-3" />
        </a>
      </p>
    </section>
  );
}

/** A requirement for admission to the master's programme as a rule of the year, and how far the plan goes towards it. */
export function AdmissionRule({ rule, master, names }: { rule: MarkedAdmissionRule; master: string; names: Names }) {
  const t = useMessages();
  const language = useLanguage();
  const words = t.planner.admission.rule;
  const text =
    rule.rule.kind === "course"
      ? words.course(clauseText(rule, names, language, t), master)
      : rule.rule.kind === "atLeast"
        ? words.someOf(rule.rule.count, master)
        : rule.rule.of.every((r) => r.kind === "course")
          ? words.oneOf(master)
          : words.alternatives(master);
  return (
    <RuleRow
      marker={<RuleMarker marker={rule.marker} done={rule.met} />}
      done={rule.met}
      text={text}
      progress={t.of(t.format.number(rule.have), t.format.count(rule.need))}
    />
  );
}
