import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/primitives";
import type { ListedRound, MarkedDegreeRule, PickProgress } from "@/domain/planner";
import type { PlanChoice, PlanRequirement, Theme } from "@/domain/programme-plans";
import { useMessages } from "@/hooks/use-preferences";
import type { Messages } from "@/lib/i18n/messages";

/**
 * One shape per rule of the year, as paths in a 10 by 10 box: a dot, a triangle, a square, a ring and a diamond. Most
 * years have one or two rules, so the first two differ the most, and the diamond, which reads as a dot when small,
 * comes last.
 */
const SHAPES = [
  "M5 .5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9Z",
  "M5 0 10 9.5H0Z",
  "M.75 .75h8.5v8.5H.75Z",
  "M5 .5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9Zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5Z",
  "M5 0 10 5 5 10 0 5Z",
];

export function Met() {
  return <CheckIcon className="mr-0.5 inline size-[1em] align-[-0.15em]" aria-hidden />;
}

/** Marks a rule of the year and the courses that count towards it with the same shape. */
export function RuleMarker({ marker, done = false, label }: { marker: number; done?: boolean; label?: string }) {
  return (
    <svg
      viewBox="0 0 10 10"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
      className={cn("inline-block size-2.5 shrink-0 fill-primary", done && "opacity-40")}
    >
      <path d={SHAPES[marker % SHAPES.length]} fillRule="evenodd" />
    </svg>
  );
}

/** Shared row for a pick, degree or admission rule with its marker and progress count. */
export function RuleRow({ marker, done, text, progress }: { marker: ReactNode; done: boolean; text: string; progress?: string }) {
  return (
    <p className="flex items-baseline gap-2">
      {marker}
      <span>
        {text}{" "}
        {progress && (
          <span className={cn("whitespace-nowrap", done ? "font-medium text-met" : "text-muted-foreground")}>
            {done && <Met />}
            {progress}
          </span>
        )}
      </span>
    </p>
  );
}

function ThemeBadge({ theme, done, suffix }: { theme: Theme; done: boolean; suffix?: string }) {
  const { short, name } = useMessages().planner.themes[theme];
  return (
    <Badge variant="outline" title={name} className={cn(done && "opacity-50")}>
      {suffix ? `${short} ${suffix}` : short}
    </Badge>
  );
}

/** Chalmers' own words when they say more than a label, else a sentence from the numbers, if there are any. */
function pickText({ text, minCourses, minCredits }: PlanChoice, t: Messages) {
  if (text && !/^compulsory elective$/i.test(text)) return text;
  if (minCourses) return t.planner.pickAtLeast(t.format.count(minCourses));
  if (minCredits) return t.planner.pickAtLeast(t.credits(minCredits));
  return t.planner.pickSome;
}

const progressText = ({ have, need, unit }: { have: number; need: number; unit: "courses" | "credits" }, t: Messages) =>
  t.of(t.format.number(have), unit === "courses" ? t.format.count(need) : t.credits(need));

/** A rule that asks for some of the marked courses, and how far the courses of every year go towards it. */
export function PickRule({
  pick,
  marker,
  progress: { have, need, unit, done },
}: {
  pick: PlanChoice;
  marker: number;
  progress: PickProgress;
}) {
  const t = useMessages();
  return (
    <RuleRow
      marker={<RuleMarker marker={marker} done={done} />}
      done={done}
      text={pickText(pick, t)}
      progress={need !== null ? progressText({ have, need, unit }, t) : undefined}
    />
  );
}

/** What a degree requirement asks for, in short. A list of one course names it, and says so when no year of the plan has it. */
function requirementText(requirement: PlanRequirement, offered: ReadonlySet<string>, t: Messages) {
  if (requirement.kind === "theme") return t.planner.themeCredits;
  const [code, ...others] = requirement.courses;
  return code && others.length === 0 ? t.planner.courseForDegree(code, offered.has(code)) : t.planner.someOfMarked(requirement.minCourses);
}

/** A requirement of the whole degree, and how far the compulsory courses and the picks of every year go towards it. */
export function DegreeRule({ rule, offered }: { rule: MarkedDegreeRule; offered: ReadonlySet<string> }) {
  const t = useMessages();
  const { requirement, marker, have, need, unit, done } = rule;
  return (
    <RuleRow
      marker={
        requirement.kind === "theme" ? <ThemeBadge theme={requirement.theme} done={done} /> : <RuleMarker marker={marker} done={done} />
      }
      done={done}
      text={requirementText(requirement, offered, t)}
      progress={progressText({ have, need, unit }, t)}
    />
  );
}

/**
 * What a course counts towards, after its name: the marker of each pick and list of courses it is one of, then the
 * credits it gives each theme, then the requirements for admission to the master's programme it meets.
 */
export function RoundMarks({
  picks,
  marks,
  admission,
  master,
}: Pick<ListedRound, "picks" | "marks" | "admission"> & { master: string | undefined }) {
  const t = useMessages();
  const admissionMarks = master ? admission : [];
  if (picks.length + marks.length + admissionMarks.length === 0) return null;
  return (
    // The space before keeps the marks on the line of the name's last word.
    <>
      {"\u00A0"}
      <span className="inline-flex items-center gap-1.5 align-middle">
        {picks.map(({ marker, done }) => (
          <RuleMarker key={marker} marker={marker} done={done} label={t.planner.oneOfPick} />
        ))}
        {marks.map(({ requirement, marker, done, amount }) =>
          requirement.kind === "theme" ? (
            <ThemeBadge key={marker} theme={requirement.theme} done={done} suffix={t.credits(amount)} />
          ) : (
            <RuleMarker key={marker} marker={marker} done={done} label={t.planner.oneOfDegree} />
          ),
        )}
        {master &&
          admissionMarks.map(({ marker, done }) => (
            <RuleMarker key={marker} marker={marker} done={done} label={t.planner.admission.mark(master)} />
          ))}
      </span>
    </>
  );
}
