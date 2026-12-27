import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { QUESTION_COUNT, QUESTION_POINTS } from "@/domain/wrapped-exam";
import type { WrappedExam } from "@/domain/wrapped";
import { useMessages } from "@/hooks/use-messages";
import { focusHeading } from "./focus-heading";
import { PenLoop, PenText } from "./pen";

/** Where the visitor is in the exam, and what a question tells it. `A` is what an answer to the question is. */
export interface Turn<A> {
  /** From 1. */
  number: number;
  /** Points on this question once it is handed in. */
  earned: number | null;
  /** The answer so far, or null while there is none. */
  answer: A | null;
  /** Changes the answer. Does nothing once it is handed in. */
  onAnswer: (update: (answer: A | null) => A) => void;
  onHandIn: (points: number) => void;
  onNext: () => void;
}

const SHEET_GAP = 4;

/** A sheet of paper, on top of the `below` sheets that are left. */
export function Sheet({ below = 0, className, children }: { below?: number; className?: string; children: ReactNode }) {
  const edges = Array.from({ length: below }, (_, i) => (i + 1) * SHEET_GAP).flatMap((offset) => [
    `${offset}px ${offset}px 0 -1px var(--paper)`,
    `${offset}px ${offset}px 0 0 var(--border)`,
  ]);
  return (
    // The room on the right is for the edges of the sheets below. The sheet slides in from the page's margin, so the
    // page never gets wider than the screen.
    <div className="mx-auto w-full max-w-xl" style={{ paddingRight: below * SHEET_GAP }}>
      <div
        style={{ boxShadow: edges.join(", ") }}
        className={cn(
          "flex animate-in flex-col gap-4 border bg-(--paper) p-4 duration-300 fade-in slide-in-from-right-4 motion-reduce:animate-none sm:p-6",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface QuestionSheetProps {
  turn: Pick<Turn<never>, "number" | "earned" | "onNext">;
  title: ReactNode;
  prompt: ReactNode;
  /** Where the answer is drawn. */
  children: ReactNode;
  /** What the visitor has answered so far, in words. */
  answer?: ReactNode;
  /** What really happened, shown once the answer is handed in. */
  correction: ReactNode;
  /** Hands the answer in. Null while there is none, and missing for a question that hands itself in. */
  onSubmit?: (() => void) | null;
}

/** One question: it asks, takes an answer, and shows the marked answer in its place. */
export function QuestionSheet({ turn, title, prompt, children, answer, correction, onSubmit }: QuestionSheetProps) {
  const t = useMessages();
  const { number, earned } = turn;
  const marked = earned !== null;
  return (
    <Sheet below={QUESTION_COUNT - number}>
      <div className="relative flex flex-col gap-1.5">
        <p className="text-sm text-muted-foreground">
          {t.wrapped.question(number)} ({t.wrapped.points(QUESTION_POINTS)})
        </p>
        <h1
          ref={focusHeading}
          tabIndex={-1}
          className="wrapped-print pr-16 text-xl leading-snug font-bold text-balance outline-none sm:text-2xl"
        >
          {title}
        </h1>
        <p className="wrapped-print text-lg leading-snug text-pretty">{prompt}</p>
        {marked && (
          <span className="absolute -top-1 -right-1 grid h-14 w-16 place-items-center">
            <PenText text={`${earned}p`} after={0.5} className="h-9" />
            <PenLoop after={1} />
          </span>
        )}
      </div>
      {children}
      <div aria-live="polite" className={cn("flex flex-col gap-1", onSubmit !== undefined && "min-h-14")}>
        {marked ? (
          <>
            <p className="sr-only">{t.wrapped.pointsOf(earned, QUESTION_POINTS)}</p>
            {correction}
          </>
        ) : (
          answer && <p className="text-lg font-medium text-(--ink) tabular-nums first-letter:uppercase">{answer}</p>
        )}
      </div>
      {marked ? (
        <Button size="lg" className="h-11 text-base" onClick={turn.onNext}>
          {number < QUESTION_COUNT ? t.wrapped.next : t.wrapped.finish}
        </Button>
      ) : (
        onSubmit !== undefined && (
          <Button size="lg" className="h-11 text-base" disabled={onSubmit === null} onClick={onSubmit ?? undefined}>
            {t.wrapped.handIn}
          </Button>
        )
      )}
    </Sheet>
  );
}

/** The marker's comment, as printed text. */
export const Comment = ({ children }: { children: ReactNode }) => (
  <p className="wrapped-print text-lg leading-snug text-pretty first-letter:uppercase">{children}</p>
);

/** Links to the exam on its course page, where its old paper may be. It opens in a new tab, so the exam goes on in this one. */
export function ExamLink({ exam }: { exam: WrappedExam }) {
  const t = useMessages();
  return (
    <p className="text-sm text-muted-foreground">
      <Link
        to="/course/$code"
        params={{ code: exam.course.code }}
        search={{ sitting: exam.date }}
        target="_blank"
        className="underline underline-offset-4 hover:text-foreground"
      >
        {t.wrapped.seeCourse(exam.course.code)}
      </Link>
      {exam.hasPaper && <>. {t.wrapped.seePaper}</>}
    </p>
  );
}
