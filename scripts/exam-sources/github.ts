/** Reads exam archives hosted in public GitHub repositories via the recursive Git trees API. */
import { z } from "zod";
import { fetchJson } from "../http.ts";
import { courseCodesIn, knownDate, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const treeSchema = z.object({ truncated: z.literal(false), tree: z.array(z.object({ path: z.string(), type: z.string() })) });
type ReadPath = (path: string) => Omit<LinkedFile, "url">[];

const exam = (codes: readonly string[], date: string, hasSolution: boolean, extra: Partial<LinkedFile> = {}): Omit<LinkedFile, "url">[] =>
  codes.map((code) => ({ code, date, kind: "exam", hasPaper: !hasSolution, hasSolution, ...extra }));

const githubSource = (name: string, repository: string, readPath: ReadPath): ExamSource => ({
  name,
  async fetchPapers() {
    const token = process.env.GITHUB_TOKEN;
    const { tree } = await fetchJson(`https://api.github.com/repos/${repository}/git/trees/HEAD?recursive=1`, treeSchema, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    const link = (p: string) => `https://github.com/${repository}/blob/HEAD/${p.split("/").map(encodeURIComponent).join("/")}`;
    return pairFiles(
      tree.flatMap(({ path, type }) => (type === "blob" ? readPath(path).map((file) => ({ ...file, url: link(path) })) : [])),
    );
  },
});

const monthlyPapers =
  (codes: readonly string[], pattern: RegExp): ReadPath =>
  (path) => {
    const [, year, month] = pattern.exec(path) ?? [];
    return year ? exam(codes, knownDate(year, month), /sol/i.test(path.split("/").at(-1) ?? "")) : [];
  };

export const readSkipPath: ReadPath = (path) => {
  const [, year, month, day, content, rest = ""] =
    /^exams\/[^/]+\/(\d{4})-(\d\d)-(\d\d)\/(Exam|Combined|Answer)-(.+)\.pdf$/.exec(path) ?? [];
  if (!year || rest.includes("practice") || (content !== "Exam" && !/off\w*al/.test(rest))) return [];
  const [codes = ""] = rest.split("-");
  return exam(courseCodesIn(codes.replaceAll("_", " ")), knownDate(year, month, day), content !== "Exam", {
    hasPaper: content !== "Answer",
  });
};

export const readDataStructuresPath: ReadPath = (path) => {
  const [, year, month, day, folder = "", content = ""] = /^(\d{4})-(\d\d)-(\d\d)\/(.*)(exam|solution).*\.pdf$/i.exec(path) ?? [];
  if (!year || /dit961/i.test(path)) return [];
  const campus = /johanneberg|lindholmen/i.exec(path)?.[0];
  return exam(["DAT038", "TDA417", "DAT495", "DAT525"], knownDate(year, month, day), /solution/i.test(folder + content), {
    ...(campus && { variant: `${campus[0]!.toUpperCase()}${campus.slice(1)}` }),
  });
};

const PYTHON_FOLDER_CODES: Readonly<Record<string, readonly string[]>> = {
  "2201": ["DAT455", "DAT505"],
  "2203": ["DAT445"],
  "2206": ["DAT505"],
  "2303": ["DAT445"],
  "2403": ["DAT445", "DAT555", "TDA548"],
  "2501": ["DAT645"],
};

export const readPythonPath: ReadPath = (path) => {
  const [, year = "", month = "", content = ""] = /^(\d\d)(\d\d)\/(.*facit.*\.org|.*exam.*\.pdf|inspera.*\.pdf)$/.exec(path) ?? [];
  const inFolder = exam(PYTHON_FOLDER_CODES[year + month] ?? [], knownDate(`20${year}`, month), content.endsWith(".org"));
  const name = /^unsolved\/([^/]+\.pdf)$/.exec(path)?.[1] ?? "";
  const file = readFileName([name]);
  if (!file) return inFolder;
  const codes = courseCodesIn(name);
  return (codes.length > 0 ? codes : ["DAT455"]).map((code) => ({ ...file, code }));
};

export const readAdvancedPythonPath = monthlyPapers(
  ["DAT515", "DAT516", "DAT690"],
  /^exams\/(?:exam|solutions)_(\d{4})_(\d\d)\.(?:pdf|py)$/,
);
export const readScientificPythonPath = monthlyPapers(["DAT171"], /^previous_exams\/exam_[\d-]+\/exam_(\d{4})-(\d\d)\.md$/);
export const readDslPath = monthlyPapers(["DAT326"], /^Exam\/[\d-]+\/(?:Exam|Sol\w*)[-_](\d{4})[-_](\d\d)(?:\.lhs)?\.pdf$/);
export const readAfpPath = monthlyPapers(["TDA342"], /^lout\/assets\/exams\/(?:[\d-]+\/)?(\d{4})-(\d\d)(?:-solved)?\.pdf$/);

const PLT_MONTHS = ["01", "04", "08"];
export const readPltPath: ReadPath = (path) => {
  const [, content, year, number] = /^exams\/(exam|solutions)-plt-(\d{4})-([123])\.pdf$/.exec(path) ?? [];
  return year ? exam(["DAT151", "DAT150"], knownDate(year, PLT_MONTHS[Number(number) - 1]), content === "solutions") : [];
};

export const readVectorFieldsPath: ReadPath = (path) => {
  const name = /^doc\/(?:static\/\d{4}\/)?pub\/download\/tentamina\/([^/]+\.pdf)$/.exec(path)?.[1] ?? "";
  const [, year, month] = /^tent(\d\d)(\d\d)\D/.exec(name) ?? [];
  if (year) return exam(["FFM234"], knownDate(`20${year}`, month), name.includes("losn"));
  const file = readFileName([name]);
  return file ? courseCodesIn(name).map((code) => ({ ...file, code })) : [];
};

export const readAppliedMlPath: ReadPath = (path) => {
  const name = /^DAT341_Applied_machine_learning\/Exam\/((?:DIT\d+_)?DAT34\d_[^/]+\.pdf)$/.exec(path)?.[1] ?? "";
  const file = readFileName([name]);
  return file && file.date >= "2022" ? courseCodesIn(name).map((code) => ({ ...file, code })) : [];
};

export const skip = githubSource("skip", "skipgu/past-exams", readSkipPath);
export const dataStructures = githubSource("data-structures", "ChalmersGU-data-structure-courses/past-exams", readDataStructuresPath);
export const python = githubSource("python", "jyp/python-courses-exams", readPythonPath);
export const advancedPython = githubSource("advanced-python", "cse-chalmers-gu-python/chalmers-advanced-python", readAdvancedPythonPath);
export const scientificPython = githubSource("scientific-python", "Micket/pycourse", readScientificPythonPath);
export const dslsOfMath = githubSource("dsls-of-math", "DSLsofMath/DSLsofMath", readDslPath);
export const functionalProgramming = githubSource("functional-programming", "teach-afp/www", readAfpPath);
export const programmingLanguages = githubSource("programming-languages", "teach-plt/www", readPltPath);
export const vectorFields = githubSource("vector-fields", "physics-chalmers/ffm234", readVectorFieldsPath);
export const appliedMachineLearning = githubSource("applied-machine-learning", "tianshuoxiao/Chalmers", readAppliedMlPath);
