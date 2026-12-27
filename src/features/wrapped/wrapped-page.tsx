import "./wrapped.css";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import type { Dispatch } from "react";
import type { z } from "zod";
import { wrappedQuery } from "@/data/queries";
import type { Wrapped } from "@/domain/wrapped";
import { ANSWERS, type ExamAction, type ExamState } from "@/domain/wrapped-exam";
import { CurveQuestion } from "./curve-question";
import { DayQuestion } from "./day-question";
import { DuelQuestion } from "./duel-question";
import { HallQuestion } from "./hall-question";
import type { Turn } from "./question-sheet";
import { Result } from "./result";
import { SplitQuestion } from "./split-question";
import { Start } from "./start";
import { useExam } from "./use-exam";

const route = getRouteApi("/wrapped/2026");

/** A year of exams at Chalmers as an exam: a cover sheet, five questions answered by hand, and a grade in red pen. */
export function WrappedPage() {
  const { data: wrapped } = useSuspenseQuery(wrappedQuery);
  const { points: senderPoints } = route.useSearch();
  const { exam, dispatch, programme, setProgramme } = useExam();
  const known = wrapped.programmes.find(({ code }) => code === programme);

  /** Every new sheet starts at its top. */
  const turnTo = (action: ExamAction) => {
    dispatch(action);
    scrollTo({ top: 0, behavior: "instant" });
  };
  const start = () => turnTo({ type: "start", at: Date.now() });

  return (
    <div className="wrapped">
      {exam.stage === "cover" && (
        <Start wrapped={wrapped} programme={known?.code} onProgrammeChange={setProgramme} senderPoints={senderPoints} onStart={start} />
      )}
      {exam.stage === "question" && (
        <Question
          exam={exam}
          wrapped={wrapped}
          programme={known}
          dispatch={dispatch}
          onNext={() => turnTo({ type: "next", at: Date.now() })}
        />
      )}
      {exam.stage === "result" && (
        <Result
          wrapped={wrapped}
          results={exam.results}
          senderPoints={senderPoints}
          onRetake={start}
          onRestart={() => turnTo({ type: "restart" })}
        />
      )}
    </div>
  );
}

interface QuestionProps {
  exam: Extract<ExamState, { stage: "question" }>;
  wrapped: Wrapped;
  programme: Wrapped["programmes"][number] | undefined;
  dispatch: Dispatch<ExamAction>;
  onNext: () => void;
}

/** The question the exam is at. The two papers ask in the same five ways about different things. */
function Question({ exam, wrapped, programme, dispatch, onNext }: QuestionProps) {
  const { paper, points, marked } = exam;
  const number = marked ? points.length : points.length + 1;
  /** The turn of a question whose answers have the shape of `schema`. */
  const turnOf = <A,>(schema: z.ZodType<A>): Turn<A> => {
    const read = (answer: unknown) => schema.nullable().catch(null).parse(answer);
    return {
      number,
      earned: marked ? (points.at(-1) ?? null) : null,
      answer: read(exam.answer),
      onAnswer: (update) => dispatch({ type: "answer", update: (answer) => update(read(answer)) }),
      onHandIn: (earned) => dispatch({ type: "handIn", points: earned }),
      onNext,
    };
  };
  const { regular, reExam, days, through } = wrapped;
  // The key gives each question a sheet of its own.
  const key = `${paper}.${number}`;
  switch (number) {
    case 1:
      return paper === "regular" ? (
        <HallQuestion key={key} turn={turnOf(ANSWERS.hall)} exam={regular.toughest} asks="passed" />
      ) : (
        <HallQuestion key={key} turn={turnOf(ANSWERS.hall)} exam={reExam.kindest} asks="fives" />
      );
    case 2:
      return paper === "regular" ? (
        <DayQuestion key={key} turn={turnOf(ANSWERS.day)} days={days} through={through} answer={regular.busiestDay} asks="busiest" />
      ) : (
        <DayQuestion key={key} turn={turnOf(ANSWERS.day)} days={days} through={through} answer={reExam.worstDay} asks="worst" />
      );
    case 3:
      return paper === "regular" ? (
        <SplitQuestion key={key} turn={turnOf(ANSWERS.split)} exam={regular.split} shows="split" />
      ) : (
        <SplitQuestion key={key} turn={turnOf(ANSWERS.split)} exam={reExam.withoutThrees} shows="withoutThrees" />
      );
    case 4:
      return <DuelQuestion key={key} turn={turnOf(ANSWERS.duels)} wrapped={wrapped} paper={paper} programme={programme} />;
    default:
      return <CurveQuestion key={key} turn={turnOf(ANSWERS.curve)} curve={wrapped[paper].curve} through={through} paper={paper} />;
  }
}
