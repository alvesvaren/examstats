import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

export type OnLeftOut = (error: unknown) => void;

export interface ExamSource {
  name: string;
  needs?: readonly string[];
  fetchPapers: (onLeftOut: OnLeftOut) => Promise<Omit<SourcedPaper, "source">[]>;
}
