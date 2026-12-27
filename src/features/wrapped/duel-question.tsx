import { cn } from "cn";
import type { ReactNode } from "react";
import { GradeBar } from "@/components/grade";
import { passRateOf } from "@/domain/grades";
import { inLanguage } from "@/domain/names";
import { LARGE_EXAM, WRAPPED_YEAR, type DuelCourse, type Wrapped } from "@/domain/wrapped";
import { DUEL_POINTS, type PaperKind } from "@/domain/wrapped-exam";
import { useLanguage } from "@/hooks/use-language";
import { useMessages } from "@/hooks/use-messages";
import { PenLoop, PenText } from "./pen";
import { QuestionSheet, type Turn } from "./question-sheet";

interface Side {
  label: ReactNode;
  /** What the duel compares. The higher one is right. */
  value: number;
  /** The value in words, shown once the duel is decided. */
  reveal: string;
  chart?: ReactNode;
}

interface Duel {
  /** Missing when it asks what the sheet asks at its top. */
  ask?: string;
  sides: readonly [Side, Side];
  comment?: string;
}

interface DuelQuestionProps {
  /** The side picked in each duel, or null in those still open. */
  turn: Turn<(number | null)[]>;
  wrapped: Wrapped;
  paper: PaperKind;
  /** The programme picked on the cover, or undefined for all of Chalmers. */
  programme: Wrapped["programmes"][number] | undefined;
}

/** Three duels of two. Each is marked as soon as a side is picked, and the last one hands the question in. */
export function DuelQuestion({ turn, wrapped, paper, programme }: DuelQuestionProps) {
  const t = useMessages();
  const language = useLanguage();

  const words = t.wrapped.duels;
  const courseSide = (course: DuelCourse): Side => {
    const { code, name, grades } = inLanguage(course, language);
    const failRate = 1 - (passRateOf(grades) ?? 0);
    return {
      label: (
        <>
          <span className="font-semibold">{code}</span> {name}
        </>
      ),
      value: failRate,
      reveal: words.failed(failRate),
      chart: <GradeBar grades={grades} interactive={false} className="w-full" />,
    };
  };
  const { sizes } = wrapped.regular;
  const { january, august } = wrapped.reExam;
  const examsSide = (label: string, exams: number): Side => ({ label, value: exams, reveal: words.exams(exams) });
  const month = (number: string) => t.format.monthInYear(`${WRAPPED_YEAR}-${number}-01`);
  const lastDuel: Record<PaperKind, Duel> = {
    regular: {
      ask: words.askSizes(WRAPPED_YEAR),
      sides: [examsSide(words.largeExam(LARGE_EXAM), sizes.large), examsSide(words.singleExam, sizes.single)],
      comment: words.sizesAnswer(sizes.single, sizes.singlePassed),
    },
    reExam: {
      ask: words.askMonths,
      sides: [examsSide(month("01"), january.exams), examsSide(month("08"), august.exams)],
      comment: words.monthsAnswer(august.attempts / august.exams, january.attempts / january.exams),
    },
  };
  const duels: Duel[] = [
    ...(programme ?? wrapped).duels[paper].map(([a, b]): Duel => ({ sides: [courseSide(a), courseSide(b)] })),
    lastDuel[paper],
  ];
  const asksOwnCourses = programme && (paper === "regular" || programme.reExamIsOwn);
  const isRight = ({ sides }: Duel, side: number) => sides[side]!.value === Math.max(...sides.map(({ value }) => value));

  const picks = turn.answer ?? duels.map(() => null);
  const pick = (duel: number, side: number) => {
    const next = picks.with(duel, side);
    turn.onAnswer(() => next);
    if (next.includes(null)) return;
    turn.onHandIn(duels.filter((d, i) => isRight(d, next[i]!)).length * DUEL_POINTS);
  };

  return (
    <QuestionSheet turn={turn} title={words.title} prompt={words.ask(WRAPPED_YEAR)} correction={null}>
      {asksOwnCourses && <p className="-mt-2 text-sm text-muted-foreground">{words.compulsoryOn(inLanguage(programme, language).name)}</p>}
      <ol className="flex flex-col gap-3">
        {duels.map((duel, i) => {
          const picked = picks[i] ?? null;
          const decided = picked !== null;
          return (
            <li key={i} className="flex flex-col gap-1.5">
              <div className="flex min-h-7 items-center justify-between gap-2">
                <p className="wrapped-print text-lg leading-snug">{`${"abc"[i]}) ${duel.ask ?? ""}`}</p>
                {decided && (
                  <>
                    <PenText text={isRight(duel, picked) ? `+${DUEL_POINTS}` : "0"} after={0.3} className="h-6" />
                    <span className="sr-only" role="status">
                      {t.wrapped.pointsOf(isRight(duel, picked) ? DUEL_POINTS : 0, DUEL_POINTS)}
                    </span>
                  </>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {duel.sides.map((side, s) => (
                  <button
                    key={s}
                    type="button"
                    // A decided duel keeps its buttons in the tab order, so focus stays where it was.
                    aria-disabled={decided}
                    aria-pressed={picked === s}
                    onClick={() => !decided && pick(i, s)}
                    className={cn(
                      "relative flex flex-col justify-between gap-2 rounded-md border-[1.5px] p-2.5 text-left text-sm leading-snug outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      picked === s && "border-(--ink)",
                      !decided && "cursor-pointer hover:border-(--ink)",
                      decided && picked !== s && "cursor-default",
                    )}
                  >
                    {/* Only a word too long for the narrowest cards breaks, such as "samhällsbyggare". */}
                    <span className="max-w-full wrap-anywhere hyphens-auto [hyphenate-limit-chars:14_5_5]">{side.label}</span>
                    {/* Takes its room from the start, so the page does not jump. */}
                    <span
                      className={cn("flex flex-col gap-1.5 font-medium tabular-nums transition-opacity", !decided && "invisible opacity-0")}
                    >
                      {side.chart}
                      <span className="relative w-fit">
                        {side.reveal}
                        {decided && isRight(duel, s) && <PenLoop shape="wide" className="-inset-x-2.5 w-[calc(100%+1.25rem)]" />}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              {decided && duel.comment && <p className="text-sm text-muted-foreground">{duel.comment}</p>}
            </li>
          );
        })}
      </ol>
    </QuestionSheet>
  );
}
