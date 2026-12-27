import { cn } from "cn";
import { useState, type CSSProperties, type PointerEvent } from "react";
import { GradeChip } from "@/components/grade";
import { GRADE_STYLE } from "@/components/grade-style";
import { attemptsOf } from "@/domain/grades";
import { inLanguage } from "@/domain/names";
import { EVEN_SPLIT, EXAM_GRADES, setShare, splitCounts, splitPoints, type ExamGrade, type Split } from "@/domain/wrapped-exam";
import type { WrappedExam } from "@/domain/wrapped";
import { useLanguage } from "@/hooks/use-language";
import { useIsPhone } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import { Comment, ExamLink, QuestionSheet, type Turn } from "./question-sheet";
import { moveSlider } from "./slider-keys";

/** Squares side by side in a bar. */
const BAR_SQUARES = 7;
const PHONE_SQUARE = 8;
const WIDE_SQUARE = 9;
/** The tallest bar a finger can draw, as a share of everyone. Taller ones would leave the others nothing to show. */
const TALLEST = 0.62;

interface SplitQuestionProps {
  turn: Turn;
  exam: WrappedExam;
  /** What stands out in the answer. */
  shows: "split" | "withoutThrees";
}

/** Four bars of squares, one square per student. Dragging one moves students to and from the others. */
export function SplitQuestion({ turn, exam, shows }: SplitQuestionProps) {
  const t = useMessages();
  const language = useLanguage();
  const square = useIsPhone() ? PHONE_SQUARE : WIDE_SQUARE;
  const [split, setSplit] = useState<Split | null>(null);

  const words = t.wrapped.split;
  const { grades } = exam;
  const { code, name } = inLanguage(exam.course, language);
  const total = attemptsOf(grades);
  const guess = splitCounts(split ?? EVEN_SPLIT, total);
  const marked = turn.earned !== null;
  const squareSize: CSSProperties & Record<"--square", string> = { "--square": `${square}px` };
  const height = Math.ceil((total * TALLEST) / BAR_SQUARES) * square;

  const change = (grade: ExamGrade, share: number) =>
    setSplit((current) => setShare(current ?? EVEN_SPLIT, grade, Math.min(share, TALLEST)));
  const dragTo = (grade: ExamGrade, event: PointerEvent<HTMLDivElement>) => {
    const { bottom } = event.currentTarget.getBoundingClientRect();
    change(grade, (((bottom - event.clientY) / square) * BAR_SQUARES) / total);
  };

  return (
    <QuestionSheet
      turn={turn}
      title={`${code} ${name}`}
      prompt={words.ask(total, exam.date)}
      onSubmit={split === null ? null : () => turn.onHandIn(splitPoints(guess, grades))}
      correction={
        <>
          <Comment>
            {shows === "split"
              ? words.splitAnswer(grades.U, grades["3"] + grades["4"], grades["5"])
              : words.withoutThrees(grades.U, grades["3"], grades["4"], grades["5"])}
          </Comment>
          <ExamLink exam={exam} />
        </>
      }
    >
      <div className="flex justify-around py-2" style={squareSize}>
        {EXAM_GRADES.map((grade) => (
          <div key={grade} className="flex flex-col items-center gap-1.5">
            <div
              role="slider"
              tabIndex={marked ? -1 : 0}
              aria-orientation="vertical"
              aria-label={words.grade(grade)}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={guess[grade]}
              aria-disabled={marked}
              onKeyDown={(event) =>
                !marked && moveSlider(event, { value: guess[grade], max: total, page: 10 }, (value) => change(grade, value / total))
              }
              onPointerDown={(event) => {
                if (marked) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragTo(grade, event);
              }}
              onPointerMove={(event) => !marked && event.currentTarget.hasPointerCapture(event.pointerId) && dragTo(grade, event)}
              style={{ height: height + 3 * square, width: BAR_SQUARES * square + 1 }}
              className={cn(
                "wrapped-squared relative touch-none border-b-2 border-foreground/60 outline-offset-4 select-none focus-visible:outline-2 focus-visible:outline-ring",
                !marked && "cursor-ns-resize",
              )}
            >
              {marked ? (
                <>
                  <Bar count={grades[grade]} square={square} className={cn("wrapped-grow", GRADE_STYLE[grade].bg)} />
                  <div
                    className="absolute -inset-x-1 border-t-2 border-dashed border-(--ink)"
                    style={{ bottom: (guess[grade] / BAR_SQUARES) * square }}
                  />
                  <Level at={grades[grade]} square={square} className="font-semibold">
                    {t.format.count(grades[grade])}
                  </Level>
                </>
              ) : (
                <>
                  <Bar count={guess[grade]} square={square} className={cn("wrapped-hatch", split === null && "opacity-50")} />
                  <Level at={guess[grade]} square={square} className="font-medium text-(--ink)">
                    {t.format.count(guess[grade])}
                  </Level>
                </>
              )}
            </div>
            <GradeChip grade={grade} />
            {marked && <span className="text-xs text-(--ink) tabular-nums">{words.youSaid(guess[grade])}</span>}
          </div>
        ))}
      </div>
    </QuestionSheet>
  );
}

/** `count` squares in rows from the bottom up, the last row part full. */
function Bar({ count, square, className }: { count: number; square: number; className: string }) {
  const rows = Math.floor(count / BAR_SQUARES);
  return (
    <div className="absolute inset-x-0 bottom-0 flex flex-col">
      <div className={cn("wrapped-units", className)} style={{ height: square, width: (count % BAR_SQUARES) * square }} />
      <div className={cn("wrapped-units", className)} style={{ height: rows * square }} />
    </div>
  );
}

/** A number resting on top of a bar of `at` squares. */
function Level({ at, square, className, children }: { at: number; square: number; className: string; children: string }) {
  return (
    <span
      className={cn("absolute inset-x-0 mx-auto w-fit bg-(--paper) px-1 text-center text-sm leading-tight tabular-nums", className)}
      style={{ bottom: Math.ceil(at / BAR_SQUARES) * square + 4 }}
    >
      {children}
    </span>
  );
}
