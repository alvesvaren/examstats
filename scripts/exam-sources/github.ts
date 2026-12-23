/** Reads the exam archives that teachers and students keep in public GitHub repositories, from each repository's list of files. */
import { z } from "zod";
import { courseCodesIn, knownDate, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const treeSchema = z.object({ truncated: z.literal(false), tree: z.array(z.object({ path: z.string(), type: z.string() })) });

/** The files of `repository`. Actions share an address, so the token keeps them clear of each other's rate limit. */
async function listFiles(repository: string): Promise<string[]> {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`https://api.github.com/repos/${repository}/git/trees/HEAD?recursive=1`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${repository}`);
  return treeSchema.parse(await response.json()).tree.flatMap(({ path, type }) => (type === "blob" ? [path] : []));
}

const linkTo = (repository: string, path: string) =>
  `https://github.com/${repository}/blob/HEAD/${path.split("/").map(encodeURIComponent).join("/")}`;

type ReadPath = (path: string) => Omit<LinkedFile, "url">[];

const githubSource = (name: string, repository: string, readPath: ReadPath): ExamSource => ({
  name,
  fetchPapers: async () =>
    pairFiles((await listFiles(repository)).flatMap((path) => readPath(path).map((file) => ({ ...file, url: linkTo(repository, path) })))),
});

const SKIP_PATH = /^exams\/[^/]+\/(\d{4})-(\d\d)-(\d\d)\/(Exam|Combined|Answer)-(.+)\.pdf$/;
/** Also spelled "offical" and "offcial". */
const OFFICIAL = /off\w*al/;

/**
 * "exams/DIT392/2023-08-17/Combined-TDA384_DIT392-230817-official.pdf". Answers that are not official are what a student
 * handed in, and are left out.
 */
export const readSkipPath: ReadPath = (path) => {
  const [, year, month, day, content, rest = ""] = SKIP_PATH.exec(path) ?? [];
  if (!year || rest.includes("practice") || (content !== "Exam" && !OFFICIAL.test(rest))) return [];
  const [codes = ""] = rest.split("-");
  return courseCodesIn(codes.replaceAll("_", " ")).map((code) => ({
    code,
    date: knownDate(year, month, day),
    kind: "exam",
    hasPaper: content !== "Answer",
    hasSolution: content !== "Exam",
  }));
};

/** The codes that the course in data structures has today. They share exams. */
const DATA_STRUCTURES = ["DAT038", "TDA417", "DAT495", "DAT525"];
const DATA_STRUCTURES_PATH = /^(\d{4})-(\d\d)-(\d\d)\/(.*)(exam|solution).*\.pdf$/i;

/** "2024-08-22/exam.pdf". The exams of DIT961 are of another course. */
export const readDataStructuresPath: ReadPath = (path) => {
  const [, year, month, day, folder = "", content = ""] = DATA_STRUCTURES_PATH.exec(path) ?? [];
  if (!year || /dit961/i.test(path)) return [];
  const hasSolution = /solution/i.test(folder + content);
  return DATA_STRUCTURES.map((code) => ({ code, date: knownDate(year, month, day), kind: "exam", hasPaper: !hasSolution, hasSolution }));
};

const PYTHON_PATH = /^unsolved\/([^/]+\.pdf)$/;
const PYTHON_FOLDER = /^(\d\d)(\d\d)\/(.*facit.*\.org|.*exam.*\.pdf|inspera.*\.pdf)$/;
/** The courses that the exams in folders named by year and month say they are of. The other folders' exams do not say. */
const PYTHON_FOLDER_CODES: Readonly<Record<string, readonly string[]>> = {
  "2201": ["DAT455", "DAT505"],
  "2203": ["DAT445"],
  "2206": ["DAT505"],
  "2303": ["DAT445"],
  "2403": ["DAT445", "DAT555", "TDA548"],
  "2501": ["DAT645"],
};

/** "unsolved/exam-june-2021-tin214.pdf", where a name without a course is of DAT455, or "2303/facit.org". */
export const readPythonPath: ReadPath = (path) => {
  const [, year = "", month = "", content = ""] = PYTHON_FOLDER.exec(path) ?? [];
  const hasSolution = content.endsWith(".org");
  const inFolder = (PYTHON_FOLDER_CODES[year + month] ?? []).map((code) => ({
    code,
    date: knownDate(`20${year}`, month),
    kind: "exam" as const,
    hasPaper: !hasSolution,
    hasSolution,
  }));
  const name = PYTHON_PATH.exec(path)?.[1] ?? "";
  const file = readFileName(name);
  if (!file) return inFolder;
  const codes = courseCodesIn(name);
  return (codes.length > 0 ? codes : ["DAT455"]).map((code) => ({ ...file, code }));
};

/** The codes of the course in advanced Python, which share exams. */
const ADVANCED_PYTHON = ["DAT515", "DAT516", "DAT690"];
const ADVANCED_PYTHON_PATH = /^exams\/(exam|solutions)_(\d{4})_(\d\d)\.(pdf|py)$/;

/** "exams/exam_2026_08.pdf" and "exams/solutions_2026_08.py". */
export const readAdvancedPythonPath: ReadPath = (path) => {
  const [, content, year, month] = ADVANCED_PYTHON_PATH.exec(path) ?? [];
  if (!year) return [];
  const hasSolution = content === "solutions";
  return ADVANCED_PYTHON.map((code) => ({ code, date: knownDate(year, month), kind: "exam", hasPaper: !hasSolution, hasSolution }));
};

/** SKIP, for students of the former IT faculty, whose courses GU and Chalmers share. */
export const skip = githubSource("skip", "skipgu/past-exams", readSkipPath);
/** The teachers' own archive. */
export const dataStructures = githubSource("data-structures", "ChalmersGU-data-structure-courses/past-exams", readDataStructuresPath);
/** The exams of a teacher of the courses in Python. */
export const python = githubSource("python", "jyp/python-courses-exams", readPythonPath);
/** The teachers' own archive. */
export const advancedPython = githubSource("advanced-python", "cse-chalmers-gu-python/chalmers-advanced-python", readAdvancedPythonPath);
