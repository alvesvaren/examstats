import { cn } from "cn";
import { useState, type PointerEvent } from "react";
import { GRADE_STYLE } from "@/components/grade-style";
import { GradeTally } from "@/components/grade";
import { attemptsOf, GRADES, passesOf } from "@/domain/grades";
import { inLanguage } from "@/domain/names";
import { hallPoints } from "@/domain/wrapped-exam";
import { LARGE_EXAM, WRAPPED_YEAR, type WrappedExam } from "@/domain/wrapped";
import { useLanguage } from "@/hooks/use-language";
import { useIsPhone } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { Comment, ExamLink, QuestionSheet, type Turn } from "./question-sheet";
import { moveSlider } from "./slider-keys";

const PHONE_COLUMNS = 14;
const WIDE_COLUMNS = 20;
/** The seats turn from front to back in this long, in milliseconds. */
const REVEAL_MS = 900;

/** Best grade first, since the hall is read from the top. */
const FRONT_TO_BACK = GRADES.toReversed();

interface HallQuestionProps {
  turn: Turn;
  exam: WrappedExam;
  /** Whether to ask how many passed or how many got a 5. */
  asks: "passed" | "fives";
}

/** An exam hall with one seat per student. The visitor fills as many as they think passed, or got a 5. */
export function HallQuestion({ turn, exam, asks }: HallQuestionProps) {
  const t = useMessages();
  const language = useLanguage();
  const columns = useIsPhone() ? PHONE_COLUMNS : WIDE_COLUMNS;
  const [guess, setGuess] = useState<number | null>(null);

  const { grades } = exam;
  const { code, name } = inLanguage(exam.course, language);
  const seats = attemptsOf(grades);
  const answer = asks === "passed" ? passesOf(grades) : grades["5"];
  const words = t.wrapped.hall;
  const ask = asks === "passed" ? words.askPassed(seats, exam.date) : words.askFives(seats, exam.date);
  const say = asks === "passed" ? words.passed : words.gotFives;
  const marked = turn.earned !== null;
  const seatGrades = FRONT_TO_BACK.flatMap((grade) => Array.from({ length: grades[grade] }, () => grade));

  const fillTo = (event: PointerEvent<HTMLDivElement>) => {
    const hall = event.currentTarget.getBoundingClientRect();
    const rows = Math.ceil(seats / columns);
    const row = Math.floor(((event.clientY - hall.top) / hall.height) * rows);
    const column = Math.floor(((event.clientX - hall.left) / hall.width) * columns);
    // Above the first row nobody is filled, and a drag past a side stays on its row.
    const seat = row < 0 ? 0 : Math.min(row, rows - 1) * columns + Math.min(Math.max(column, -1), columns - 1) + 1;
    setGuess(Math.min(seat, seats));
  };

  return (
    <QuestionSheet
      turn={turn}
      title={`${code} ${name}`}
      prompt={ask}
      answer={guess === null ? undefined : say(guess)}
      onSubmit={guess === null ? null : () => turn.onHandIn(hallPoints(guess, answer, seats))}
      correction={
        <>
          <Comment>
            {asks === "passed"
              ? words.toughest(answer, grades["5"], LARGE_EXAM, WRAPPED_YEAR)
              : words.kindest(answer, seats, grades.U, LARGE_EXAM)}
          </Comment>
          <ExamLink exam={exam} />
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <div className="mx-auto w-1/2 border-b-2 pb-0.5 text-center text-xs text-muted-foreground">{words.front}</div>
        <div
          role="slider"
          tabIndex={marked ? -1 : 0}
          aria-label={ask}
          aria-valuemin={0}
          aria-valuemax={seats}
          aria-valuenow={guess ?? 0}
          aria-valuetext={say(guess ?? 0)}
          aria-disabled={marked}
          onKeyDown={(event) => !marked && moveSlider(event, { value: guess ?? 0, max: seats, page: columns }, setGuess)}
          onPointerDown={(event) => {
            if (marked) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            fillTo(event);
          }}
          onPointerMove={(event) => !marked && event.currentTarget.hasPointerCapture(event.pointerId) && fillTo(event)}
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          className={cn(
            "grid touch-none rounded-sm outline-offset-4 select-none focus-visible:outline-2 focus-visible:outline-ring",
            !marked && "cursor-pointer",
          )}
        >
          {seatGrades.map((grade, i) => {
            const filled = guess !== null && i < guess;
            return (
              <span key={i} className="aspect-square p-[8%]">
                <span
                  style={{ transitionDelay: marked ? `${(i / seats) * REVEAL_MS}ms` : undefined }}
                  className={cn(
                    "block size-full rounded-[3px] transition-colors motion-reduce:transition-none",
                    filled ? "border-2 border-(--ink)" : "border-[1.5px] border-(--paper-line)",
                    marked ? GRADE_STYLE[grade].bg : filled && "wrapped-hatch",
                  )}
                />
              </span>
            );
          })}
        </div>
        {marked && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <GradeTally grades={grades} />
            <span className="flex items-center gap-1.5 text-(--ink)">
              <span className="size-4 rounded-[3px] border-2 border-(--ink)" />
              {t.wrapped.split.youSaid(guess ?? 0)}
            </span>
          </div>
        )}
      </div>
    </QuestionSheet>
  );
}
