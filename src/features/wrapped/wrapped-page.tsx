import "./wrapped.css";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useReducer, useState } from "react";
import { wrappedQuery } from "@/data/queries";
import type { Wrapped } from "@/domain/wrapped";
import { examStep, type ExamAction, type ExamState } from "@/domain/wrapped-exam";
import { usePlannerMemory } from "@/hooks/use-planner-memory";
import { CurveQuestion } from "./curve-question";
import { DayQuestion } from "./day-question";
import { DuelQuestion } from "./duel-question";
import { HallQuestion } from "./hall-question";
import type { Turn } from "./question-sheet";
import { Result } from "./result";
import { SplitQuestion } from "./split-question";
import { Start } from "./start";

const route = getRouteApi("/wrapped/2026");

/** A year of exams at Chalmers as an exam: a cover sheet, five questions answered by hand, and a grade in red pen. */
export function WrappedPage() {
  const { data: wrapped } = useSuspenseQuery(wrappedQuery);
  const { points: senderPoints } = route.useSearch();
  // Someone who has planned a programme on this device most likely studies it.
  const { memory } = usePlannerMemory();
  const [programme, setProgramme] = useState(memory.last?.programme);
  const known = wrapped.programmes.find(({ code }) => code === programme);
  const [state, dispatch] = useReducer(examStep, { stage: "cover" });

  /** Every new sheet starts at its top. */
  const turnTo = (action: ExamAction) => {
    dispatch(action);
    scrollTo({ top: 0, behavior: "instant" });
  };
  const start = () => turnTo({ type: "start", at: Date.now() });

  return (
    <div className="wrapped">
      {state.stage === "cover" && (
        <Start wrapped={wrapped} programme={known?.code} onProgrammeChange={setProgramme} senderPoints={senderPoints} onStart={start} />
      )}
      {state.stage === "question" && (
        <Question
          state={state}
          wrapped={wrapped}
          programme={known}
          onHandIn={(points) => dispatch({ type: "handIn", points })}
          onNext={() => turnTo({ type: "next", at: Date.now() })}
        />
      )}
      {state.stage === "result" && <Result wrapped={wrapped} results={state.results} senderPoints={senderPoints} onRetake={start} />}
    </div>
  );
}

interface QuestionProps extends Pick<Turn, "onHandIn" | "onNext"> {
  state: Extract<ExamState, { stage: "question" }>;
  wrapped: Wrapped;
  programme: Wrapped["programmes"][number] | undefined;
}

/** The question the exam is at. The two papers ask in the same five ways about different things. */
function Question({ state, wrapped, programme, ...handlers }: QuestionProps) {
  const { paper, points, marked } = state;
  const number = marked ? points.length : points.length + 1;
  const turn: Turn = { number, earned: marked ? (points.at(-1) ?? null) : null, ...handlers };
  const { regular, reExam, days } = wrapped;
  // The key starts each question with an empty answer.
  const key = `${paper}.${number}`;
  switch (number) {
    case 1:
      return paper === "regular" ? (
        <HallQuestion key={key} turn={turn} exam={regular.toughest} asks="passed" />
      ) : (
        <HallQuestion key={key} turn={turn} exam={reExam.kindest} asks="fives" />
      );
    case 2:
      return paper === "regular" ? (
        <DayQuestion key={key} turn={turn} days={days} answer={regular.busiestDay} asks="busiest" />
      ) : (
        <DayQuestion key={key} turn={turn} days={days} answer={reExam.worstDay} asks="worst" />
      );
    case 3:
      return paper === "regular" ? (
        <SplitQuestion key={key} turn={turn} exam={regular.split} shows="split" />
      ) : (
        <SplitQuestion key={key} turn={turn} exam={reExam.withoutThrees} shows="withoutThrees" />
      );
    case 4:
      return <DuelQuestion key={key} turn={turn} wrapped={wrapped} paper={paper} programme={programme} />;
    default:
      return <CurveQuestion key={key} turn={turn} curve={wrapped[paper].curve} paper={paper} />;
  }
}
