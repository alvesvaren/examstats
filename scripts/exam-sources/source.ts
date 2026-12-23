import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

/** A site that links to old exams. Only its own module knows how the site looks. */
export interface ExamSource {
  /** Names the source in `data/exams.json`. */
  name: string;
  /** What the source needs from the environment to be read. Without it, the source keeps its previous papers. */
  needs?: readonly string[];
  /** Every paper with a course code. Throws when the site is down or no longer reads as expected. */
  fetchPapers: () => Promise<Omit<SourcedPaper, "source">[]>;
}
