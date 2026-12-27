import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { DAY_MS } from "@/domain/course-stats";
import { inLanguage } from "@/domain/names";
import { LARGE_DAY, WRAPPED_YEAR, type WrappedDay } from "@/domain/wrapped";
import { badDayPoints, busyDayPoints, failRateOf } from "@/domain/wrapped-exam";
import { useLanguage } from "@/hooks/use-language";
import { useMessages } from "@/hooks/use-messages";
import { PenLoop } from "./pen";
import { Comment, QuestionSheet, type Turn } from "./question-sheet";
import { useDrag } from "./use-drag";

const DAYS_IN_WEEK = 7;
const JANUARY_FIRST = Date.UTC(WRAPPED_YEAR, 0, 1);
const DAYS_IN_YEAR = (Date.UTC(WRAPPED_YEAR + 1, 0, 1) - JANUARY_FIRST) / DAY_MS;

const isoDay = (index: number) => new Date(JANUARY_FIRST + index * DAY_MS).toISOString().slice(0, "2026-01-01".length);
const indexOfDay = (date: string) => (Date.parse(date) - JANUARY_FIRST) / DAY_MS;

/** The year's months, each with its days and how many places after Monday the first one comes. */
const MONTHS = Object.entries(
  Object.groupBy(
    Array.from({ length: DAYS_IN_YEAR }, (_, i) => isoDay(i)),
    (date) => date.slice(0, "2026-01".length),
  ),
).map(([month, days = []]) => ({ month, days, offset: (new Date(days[0] ?? month).getUTCDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK }));

const KEY_STEPS: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -DAYS_IN_WEEK,
  ArrowDown: DAYS_IN_WEEK,
  PageUp: -30,
  PageDown: 30,
};

/** Where the keyboard starts when no day is picked. */
const KEYBOARD_START = indexOfDay(`${WRAPPED_YEAR}-06-15`);

interface DayQuestionProps {
  turn: Turn<string>;
  days: readonly WrappedDay[];
  /** The last day with results. */
  through: string;
  answer: string;
  /** Whether to ask for the day with the most results or the one with the lowest pass rate. */
  asks: "busiest" | "worst";
}

/** A calendar where the visitor picks a day. Marked, it shades every day and keeps answering for the day under the pointer. */
export function DayQuestion({ turn, days, through, answer, asks }: DayQuestionProps) {
  const t = useMessages();
  const { answer: guess, onAnswer } = turn;
  /** The day looked at once the answer is handed in. */
  const [looked, setLooked] = useState<string | null>(null);

  const words = t.wrapped.days;
  const marked = turn.earned !== null;
  const picked = (marked ? looked : null) ?? guess;
  const byDate = new Map(days.map((day) => [day.date, day]));
  const right = byDate.get(answer)!;
  const pick = (date: string) => (marked ? setLooked(date) : onAnswer(() => date));

  /** Before the answer is in, a day only says its name, or that there is nothing to pick it for. */
  const describe = (date: string) => {
    if (date > through) return words.noResultsYet(date);
    if (!marked) return t.format.weekday(date);
    const day = byDate.get(date);
    if (!day) return words.noExams(date);
    return words.day(date, day.attempts, day.exams);
  };

  const pickAt = ({ clientX, clientY }: PointerEvent) => {
    const date = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-date]")?.dataset.date;
    if (date) pick(date);
  };
  const drag = useDrag(pickAt);
  const pickByKey = (event: KeyboardEvent) => {
    const now = picked ? indexOfDay(picked) : null;
    const step = KEY_STEPS[event.key];
    const ends: Partial<Record<string, number>> = { Home: 0, End: DAYS_IN_YEAR - 1 };
    const next = ends[event.key] ?? (step === undefined ? undefined : now === null ? KEYBOARD_START : now + step);
    if (next === undefined) return;
    event.preventDefault();
    pick(isoDay(Math.min(Math.max(next, 0), DAYS_IN_YEAR - 1)));
  };

  /** How dark a day is once the answer is out, from 0 to 1. */
  const shadeOf = (day: WrappedDay | undefined) => {
    if (!day) return 0;
    if (asks === "busiest") return 0.12 + 0.88 * (day.attempts / right.attempts);
    return day.attempts < LARGE_DAY ? 0 : failRateOf(day) / failRateOf(right);
  };
  /** Shaded days need no edge, and days without results yet have a faint one. */
  const edgeOf = (date: string, shade: number) => {
    if (date === guess) return "border-(--ink) ring-1 ring-(--ink)";
    if (date > through) return "border-(--paper-line)";
    return shade > 0 ? "border-transparent" : "border-(--empty)";
  };
  const shadeColour = asks === "busiest" ? "var(--foreground)" : "var(--grade-u)";

  return (
    <QuestionSheet
      turn={turn}
      title={words[asks]}
      prompt={asks === "busiest" ? words.askBusiest(WRAPPED_YEAR) : words.askWorst(LARGE_DAY)}
      answer={guess ? describe(guess) : undefined}
      onSubmit={guess ? () => turn.onHandIn((asks === "busiest" ? busyDayPoints : badDayPoints)(guess, days)) : null}
      correction={
        <>
          <Comment>
            {asks === "busiest"
              ? words.busiestAnswer(answer, right.attempts, right.exams)
              : words.worstAnswer(answer, right.passes / right.attempts, right.attempts)}
          </Comment>
          <p className="min-h-10 text-sm text-muted-foreground first-letter:uppercase">
            {looked === null ? words.explore : <DayDetails day={byDate.get(looked)} text={describe(looked)} />}
          </p>
        </>
      }
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label={words.calendar(WRAPPED_YEAR)}
        aria-valuemin={0}
        aria-valuemax={DAYS_IN_YEAR - 1}
        aria-valuenow={picked ? indexOfDay(picked) : KEYBOARD_START}
        aria-valuetext={describe(picked ?? isoDay(KEYBOARD_START))}
        onKeyDown={pickByKey}
        {...drag}
        className="grid cursor-pointer touch-pan-y grid-cols-3 gap-x-4 gap-y-2 outline-offset-4 select-none focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-4 sm:gap-x-5 sm:gap-y-3"
      >
        {MONTHS.map(({ month, days: dates, offset }) => (
          <div key={month} className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground first-letter:uppercase">{t.format.monthInYear(month)}</span>
            <div className="grid grid-cols-7">
              {dates.map((date, i) => {
                const isPicked = date === picked;
                const isGuess = date === guess;
                const shade = marked ? shadeOf(byDate.get(date)) : 0;
                return (
                  <span
                    key={date}
                    data-date={date}
                    style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                    className="relative aspect-square p-[7%]"
                  >
                    <span
                      style={marked ? { backgroundColor: `color-mix(in oklab, ${shadeColour} ${shade * 100}%, transparent)` } : undefined}
                      className={cn(
                        "block size-full rounded-[2px] border",
                        marked && "transition-colors duration-500 motion-reduce:transition-none",
                        edgeOf(date, shade),
                        isGuess && !marked && "bg-(--ink)",
                        marked && isPicked && !isGuess && "ring-2 ring-ring",
                      )}
                    />
                    {marked && date === answer && <PenLoop after={0.6} strokeWidth={8} className="-inset-1.5 size-[calc(100%+0.75rem)]" />}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </QuestionSheet>
  );
}

/** How one day went, with a link to its largest course. */
function DayDetails({ day, text }: { day: WrappedDay | undefined; text: string }) {
  const t = useMessages();
  const language = useLanguage();
  if (!day) return text;
  const { code, name } = inLanguage(day.largest, language);
  return (
    <>
      {text}, {t.wrapped.days.passed(day.passes / day.attempts)}.{" "}
      <Link
        to="/course/$code"
        params={{ code }}
        search={{ sitting: day.date }}
        target="_blank"
        className="underline underline-offset-4 hover:text-foreground"
      >
        {t.wrapped.days.largest(`${code} ${name}`)}
      </Link>
    </>
  );
}
