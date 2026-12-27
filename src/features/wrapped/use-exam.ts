import { useEffect, useReducer, useState } from "react";
import { WRAPPED_YEAR } from "@/domain/wrapped";
import { examStep, parseExamSession } from "@/domain/wrapped-exam";
import { usePlannerMemory } from "@/hooks/use-planner-memory";

const STORAGE_KEY = `u345-wrapped-${WRAPPED_YEAR}`;

function readStored() {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** The exam and the programme picked for it. The tab keeps both, so they survive a reload and the back button. */
export function useExam() {
  const [stored] = useState(() => parseExamSession(readStored()));
  const { memory } = usePlannerMemory();
  // Someone who has planned a programme on this device most likely studies it.
  const [programme, setProgramme] = useState(stored ? stored.programme : (memory.last?.programme ?? null));
  const [exam, dispatch] = useReducer(examStep, stored?.exam ?? { stage: "cover" });
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ programme, exam }));
    } catch {
      // Private windows can refuse storage. The exam then lasts until the page is left.
    }
  }, [programme, exam]);
  return { exam, dispatch, programme, setProgramme };
}
