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

/**
 * "unsolved/exam-june-2021-tin214.pdf". A name without a course is of DAT455. The repository's newer folders do not say
 * which of the courses in Python their exams are of, so they are left out.
 */
export const readPythonPath: ReadPath = (path) => {
  const name = PYTHON_PATH.exec(path)?.[1] ?? "";
  const file = readFileName(name);
  if (!file) return [];
  const codes = courseCodesIn(name);
  return (codes.length > 0 ? codes : ["DAT455"]).map((code) => ({ ...file, code }));
};

/** SKIP, for students of the former IT faculty, whose courses GU and Chalmers share. */
export const skip = githubSource("skip", "skipgu/past-exams", readSkipPath);
/** The teachers' own archive. */
export const dataStructures = githubSource("data-structures", "ChalmersGU-data-structure-courses/past-exams", readDataStructuresPath);
/** The exams of a teacher of the courses in Python. */
export const python = githubSource("python", "jyp/python-courses-exams", readPythonPath);
