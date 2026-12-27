/**
 * Reads the sites that share old exams and writes `data/exams.json`: links to each paper and its solutions by course and
 * date. It never downloads the papers, since their authors hold the copyright. A weekly GitHub Action runs it and commits
 * the file when the links change, and `pnpm snapshot` reads it.
 */
import { z } from "zod";
import { examPapersFileSchema, isMock, linkOf, type SourcedPaper } from "../src/domain/exam-papers.ts";
import { canvas, guCanvas } from "./exam-sources/canvas.ts";
import { chalmerstenta } from "./exam-sources/chalmerstenta.ts";
import { coursePages } from "./exam-sources/course-pages.ts";
import { isInItsFolder, onDayOfCover } from "./exam-sources/covers.ts";
import { computerScience, mathematics } from "./exam-sources/department-pages.ts";
import { eSection } from "./exam-sources/dropbox.ts";
import { ftek } from "./exam-sources/ftek.ts";
import {
  advancedPython,
  appliedMachineLearning,
  dataStructures,
  dslsOfMath,
  functionalProgramming,
  programmingLanguages,
  python,
  scientificPython,
  skip,
  vectorFields,
} from "./exam-sources/github.ts";
import { gsSection, kfkbSection, kSection, vSection } from "./exam-sources/google-drive.ts";
import { indomet } from "./exam-sources/indomet.ts";
import type { ExamSource } from "./exam-sources/source.ts";
import { teacherPages } from "./exam-sources/teacher-pages.ts";
import { readOptionalJson, writeJsonLines } from "./io.ts";

const parseEnv = () => z.object({ OUT_FILE: z.string().default("data/exams.json") }).parse(process.env);

/** In order of preference, for a paper that several of them have. */
const SOURCES: readonly ExamSource[] = [
  dataStructures,
  advancedPython,
  python,
  scientificPython,
  dslsOfMath,
  functionalProgramming,
  programmingLanguages,
  vectorFields,
  coursePages,
  canvas,
  guCanvas,
  mathematics,
  computerScience,
  teacherPages,
  chalmerstenta,
  ftek,
  skip,
  appliedMachineLearning,
  indomet,
  kSection,
  vSection,
  kfkbSection,
  gsSection,
  eSection,
];

/** A source that suddenly has less than this share of its papers has more likely broken than removed them. */
const MIN_KEPT_SHARE = 0.5;

export interface Refresh {
  papers: SourcedPaper[];
  /** Why each source that could not be read kept its previous papers. */
  failures: string[];
}

/** The number of a mock mostly tells it from the others of its course, and a page numbers its real exams in its own way. */
const keyOf = ({ code, date, kind, variant = "" }: SourcedPaper) => `${code} ${date} ${kind} ${isMock({ kind }) ? variant : ""}`;

/**
 * The papers of every source, by course code and date. The sites are small and run by students, so one that is down or
 * has changed keeps its `previous` papers instead of stopping the others.
 */
export async function refreshPapers(sources: readonly ExamSource[], previous: readonly SourcedPaper[]): Promise<Refresh> {
  const results = await Promise.all(
    sources.map(async ({ name, needs = [], fetchPapers }) => {
      const kept = previous.filter((p) => p.source === name);
      const missing = needs.filter((variable) => !process.env[variable]);
      if (missing.length > 0) {
        console.warn(`${name}: not read without ${missing.join(" and ")}`);
        return { papers: kept, failures: [] };
      }
      try {
        const leftOut: unknown[] = [];
        const papers = (await fetchPapers((error) => leftOut.push(error)))
          .filter(isInItsFolder)
          .map((paper) => onDayOfCover({ ...paper, source: name }));
        if (!papers.length || papers.length < kept.length * MIN_KEPT_SHARE) {
          throw new Error(`found ${papers.length} papers, and had ${kept.length}`);
        }
        for (const error of leftOut) console.warn(`${name}: went on without a page.`, error);
        // Nobody knows which papers a page that failed has, so none leave until all pages can be read.
        const read = new Set(papers.map(keyOf));
        const links = new Set(papers.flatMap(({ code, paper, solution }) => [`${code} ${paper}`, `${code} ${solution}`]));
        const mocks = Map.groupBy(kept.filter(isMock), keyOf);
        // Only the links tell mocks with the same number apart, and a mock has its day only while others share its year.
        const isRead = (paper: SourcedPaper) =>
          (isMock(paper) && links.has(`${paper.code} ${linkOf(paper)}`)) ||
          (read.has(keyOf(paper)) && (mocks.get(keyOf(paper))?.length ?? 0) <= 1);
        const unread = leftOut.length > 0 ? kept.filter((paper) => !isRead(paper)) : [];
        return { papers: examPapersFileSchema.parse({ papers: [...papers, ...unread] }).papers, failures: [] };
      } catch (error) {
        return { papers: kept, failures: [`${name}: ${error instanceof Error ? error.message : String(error)}`] };
      }
    }),
  );
  return {
    // The sort is stable, so papers of the same day stay in the order of `sources`.
    papers: results.flatMap((r) => r.papers).toSorted((a, b) => a.code.localeCompare(b.code) || (a.date ?? "").localeCompare(b.date ?? "")),
    failures: results.flatMap((r) => r.failures),
  };
}

async function main() {
  const env = parseEnv();
  const previous = (await readOptionalJson(env.OUT_FILE, examPapersFileSchema))?.papers ?? [];
  const { papers, failures } = await refreshPapers(SOURCES, previous);
  await writeJsonLines(env.OUT_FILE, {}, "papers", papers);
  for (const [source, own] of Map.groupBy(papers, (p) => p.source)) {
    console.log(`${source}: ${own.length} papers of ${new Set(own.map((p) => p.code)).size} courses`);
  }
  for (const failure of failures) console.error(`Kept the previous papers of ${failure}`);
  if (failures.length) process.exitCode = 1;
}

if (import.meta.main) await main();
