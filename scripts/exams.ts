/** Crawls old-exam link sites into `data/exams.json` (links only, never downloading papers). */
import { z } from "zod";
import { examPapersFileSchema, type SourcedPaper } from "../src/domain/exam-papers.ts";
import { canvas, guCanvas } from "./exam-sources/canvas.ts";
import { chalmerstenta } from "./exam-sources/chalmerstenta.ts";
import { coursePages } from "./exam-sources/course-pages.ts";
import { isInItsFolder, onDayOfCover } from "./exam-sources/covers.ts";
import { computerScience, mathematics } from "./exam-sources/department-pages.ts";
import { eSection } from "./exam-sources/dropbox.ts";
import { ftek } from "./exam-sources/ftek.ts";
import * as github from "./exam-sources/github.ts";
import * as drive from "./exam-sources/google-drive.ts";
import { indomet } from "./exam-sources/indomet.ts";
import type { ExamSource } from "./exam-sources/source.ts";
import { teacherPages } from "./exam-sources/teacher-pages.ts";
import { readOptionalJson, writeJsonLines } from "./io.ts";

/** In order of preference when several sources have the same paper. */
const SOURCES: readonly ExamSource[] = [
  github.dataStructures,
  github.advancedPython,
  github.python,
  github.scientificPython,
  github.dslsOfMath,
  github.functionalProgramming,
  github.programmingLanguages,
  github.vectorFields,
  coursePages,
  canvas,
  guCanvas,
  mathematics,
  computerScience,
  teacherPages,
  chalmerstenta,
  ftek,
  github.skip,
  github.appliedMachineLearning,
  indomet,
  drive.kSection,
  drive.vSection,
  drive.kfkbSection,
  drive.gsSection,
  eSection,
];

/** A source losing more than half of its papers is likely broken rather than pruned. */
const MIN_KEPT_SHARE = 0.5;
const keyOf = ({ code, date, kind }: SourcedPaper) => `${code} ${date} ${kind}`;

/** Refreshes every source; a broken source keeps its previous papers and reports a failure. */
export async function refreshPapers(sources: readonly ExamSource[], previous: readonly SourcedPaper[]) {
  const results = await Promise.all(
    sources.map(async ({ name, needs = [], fetchPapers }) => {
      const kept = previous.filter((p) => p.source === name);
      const missing = needs.filter((v) => !process.env[v]);
      if (missing.length > 0) {
        console.warn(`${name}: not read without ${missing.join(" and ")}`);
        return { papers: kept, failures: [] as string[] };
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
        const read = new Set(papers.map(keyOf));
        const unread = leftOut.length > 0 ? kept.filter((p) => !read.has(keyOf(p))) : [];
        return { papers: examPapersFileSchema.parse({ papers: [...papers, ...unread] }).papers, failures: [] as string[] };
      } catch (error) {
        return { papers: kept, failures: [`${name}: ${error instanceof Error ? error.message : String(error)}`] };
      }
    }),
  );
  return {
    papers: results.flatMap((r) => r.papers).toSorted((a, b) => a.code.localeCompare(b.code) || (a.date ?? "").localeCompare(b.date ?? "")),
    failures: results.flatMap((r) => r.failures),
  };
}

async function main() {
  const { OUT_FILE } = z.object({ OUT_FILE: z.string().default("data/exams.json") }).parse(process.env);
  const previous = (await readOptionalJson(OUT_FILE, examPapersFileSchema))?.papers ?? [];
  const { papers, failures } = await refreshPapers(SOURCES, previous);
  await writeJsonLines(OUT_FILE, {}, "papers", papers);
  for (const [source, own] of Map.groupBy(papers, (p) => p.source)) {
    console.log(`${source}: ${own.length} papers of ${new Set(own.map((p) => p.code)).size} courses`);
  }
  for (const failure of failures) console.error(`Kept the previous papers of ${failure}`);
  if (failures.length) process.exitCode = 1;
}

if (import.meta.main) await main();
