/** Reads the exam archives that teachers and students keep in public GitHub repositories, from each repository's list of files. */
import { z } from "zod";
import { fetchJson } from "../http.ts";
import { courseCodesIn, knownDate, pairFiles, readFileName, type LinkedFile, type LinkedMock } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const treeSchema = z.object({ truncated: z.literal(false), tree: z.array(z.object({ path: z.string(), type: z.string() })) });

/** The files of `repository`. Actions share an address, so the token keeps them clear of each other's rate limit. */
async function listFiles(repository: string): Promise<string[]> {
  const token = process.env.GITHUB_TOKEN;
  const { tree } = await fetchJson(`https://api.github.com/repos/${repository}/git/trees/HEAD?recursive=1`, treeSchema, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return tree.flatMap(({ path, type }) => (type === "blob" ? [path] : []));
}

const linkTo = (repository: string, path: string) =>
  `https://github.com/${repository}/blob/HEAD/${path.split("/").map(encodeURIComponent).join("/")}`;

type PathFile = Omit<LinkedFile, "url"> | Omit<LinkedMock, "url">;
type ReadPath = (path: string) => PathFile[];

const exam = (
  codes: readonly string[],
  date: string,
  hasSolution: boolean,
  extra?: Partial<Omit<LinkedFile, "url">>,
): Omit<LinkedFile, "url">[] => codes.map((code) => ({ code, date, kind: "exam", hasPaper: !hasSolution, hasSolution, ...extra }));

const mockExam = (codes: readonly string[], date: string, extra?: Partial<Omit<LinkedMock, "url">>): Omit<LinkedMock, "url">[] =>
  codes.map((code) => ({ code, date, kind: "mock-exam", hasPaper: true, hasSolution: false, page: "", ...extra }));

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
 * handed in, and are left out. A practice exam has a day that does not exist, as in "2023-03-99".
 */
export const readSkipPath: ReadPath = (path) => {
  const [, year, month, day, content, rest = ""] = SKIP_PATH.exec(path) ?? [];
  if (!year) return [];
  const codes = courseCodesIn((rest.split("-")[0] ?? "").replaceAll("_", " "));
  const isAnswer = content === "Answer";
  if (rest.includes("practice")) return mockExam(codes, year, { hasPaper: !isAnswer, hasSolution: content !== "Exam" });
  if (content !== "Exam" && !OFFICIAL.test(rest)) return [];
  return exam(codes, knownDate(year, month, day), content !== "Exam", {
    hasPaper: !isAnswer,
  });
};

/** The codes that the course in data structures has today. They share exams. */
const DATA_STRUCTURES = ["DAT038", "TDA417", "DAT495", "DAT525"];
const DATA_STRUCTURES_PATH = /^(\d{4})-(\d\d)-(\d\d)\/(.*)(exam|solution).*\.pdf$/i;

/** "2024-08-22/exam.pdf", or "exam-lindholmen.pdf" when the campuses had different exams. The exams of DIT961 are of another course. */
export const readDataStructuresPath: ReadPath = (path) => {
  const [, year, month, day, folder = "", content = ""] = DATA_STRUCTURES_PATH.exec(path) ?? [];
  if (!year || /dit961/i.test(path)) return [];
  const campus = /johanneberg|lindholmen/i.exec(path)?.[0];
  return exam(DATA_STRUCTURES, knownDate(year, month, day), /solution/i.test(folder + content), {
    ...(campus && { variant: `${campus[0]!.toUpperCase()}${campus.slice(1)}` }),
  });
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
  const inFolder = exam(PYTHON_FOLDER_CODES[year + month] ?? [], knownDate(`20${year}`, month), content.endsWith(".org"));
  const name = PYTHON_PATH.exec(path)?.[1] ?? "";
  const file = readFileName([name]);
  if (!file) return inFolder;
  const codes = courseCodesIn(name);
  return (codes.length > 0 ? codes : ["DAT455"]).map((code) => ({ ...file, code }));
};

/** The codes of the course in advanced Python, which share exams. */
const ADVANCED_PYTHON = ["DAT515", "DAT516", "DAT690"];
const ADVANCED_PYTHON_PATH = /^exams\/(exam|solutions)_(\d{4})_(\d\d)\.(pdf|py)$/;

const ADVANCED_PYTHON_DEMO = /^exams\/demo_exam_[HV]T(\d\d)_(\d)\.md$/;

/** "exams/exam_2026_08.pdf", "exams/solutions_2026_08.py" and "exams/demo_exam_HT26_1.md", a mock. */
export const readAdvancedPythonPath: ReadPath = (path) => {
  const [, demoYear, variant] = ADVANCED_PYTHON_DEMO.exec(path) ?? [];
  if (demoYear) return mockExam(ADVANCED_PYTHON, `20${demoYear}`, { variant });
  const [, content, year, month] = ADVANCED_PYTHON_PATH.exec(path) ?? [];
  return year ? exam(ADVANCED_PYTHON, knownDate(year, month), content === "solutions") : [];
};

/** Reads `pattern`, whose groups are a year and a month, as papers of `code`. */
const monthlyPapers =
  (code: string, pattern: RegExp): ReadPath =>
  (path) => {
    const [, year, month] = pattern.exec(path) ?? [];
    return year ? exam([code], knownDate(year, month), /sol/i.test(path.split("/").at(-1) ?? "")) : [];
  };

/** "previous_exams/exam_2024-08/exam_2024-08.md". The repository also has problems for exams to come, which stay unlinked. */
export const readScientificPythonPath = monthlyPapers("DAT171", /^previous_exams\/exam_[\d-]+\/exam_(\d{4})-(\d\d)\.md$/);
const DSL_PRACTICE = /^Exam\/(\d{4})-Practice\/PracticeExam\.pdf$/;
const readDslExam = monthlyPapers("DAT326", /^Exam\/[\d-]+\/(?:Exam|Sol\w*)[-_](\d{4})[-_](\d\d)(?:\.lhs)?\.pdf$/);

/**
 * "Exam/2024-03/Solution_2024-03.pdf", or "Exam/2016-Practice/PracticeExam.pdf", a mock. Most solutions are one file
 * per problem, and those are left out.
 */
export const readDslPath: ReadPath = (path) => {
  const year = DSL_PRACTICE.exec(path)?.[1];
  return year ? mockExam(["DAT326"], year) : readDslExam(path);
};
/** "lout/assets/exams/2026-03-solved.pdf", or in a folder of its own before 2016. */
export const readAfpPath = monthlyPapers("TDA342", /^lout\/assets\/exams\/(?:[\d-]+\/)?(\d{4})-(\d\d)(?:-solved)?\.pdf$/);

const PLT_PATH = /^exams\/(exam|solutions)-plt-(\d{4})-([123])\.pdf$/;
/** The exam of the course comes in January, and the re-exams in April and August. */
const PLT_MONTHS = ["01", "04", "08"];

/** "exams/solutions-plt-2022-3.pdf", the third exam of 2022. */
export const readPltPath: ReadPath = (path) => {
  const [, content, year, number] = PLT_PATH.exec(path) ?? [];
  return year ? exam(["DAT151", "DAT150"], knownDate(year, PLT_MONTHS[Number(number) - 1]), content === "solutions") : [];
};

const VECTOR_FIELDS_PATH = /^doc\/(?:static\/\d{4}\/)?pub\/download\/tentamina\/([^/]+\.pdf)$/;

/** "tent2208variant1_losn.pdf", from the years when the names had no code. */
const VECTOR_FIELDS_MONTH = /^tent(\d\d)(\d\d)\D/;

/** "doc/pub/download/tentamina/ffm234-201024_losn.pdf". The course was FFM232 before 2017. */
export const readVectorFieldsPath: ReadPath = (path) => {
  const name = VECTOR_FIELDS_PATH.exec(path)?.[1] ?? "";
  const [, year, month] = VECTOR_FIELDS_MONTH.exec(name) ?? [];
  if (year) return exam(["FFM234"], knownDate(`20${year}`, month), name.includes("losn"));
  const file = readFileName([name]);
  return file ? courseCodesIn(name).map((code) => ({ ...file, code })) : [];
};

const APPLIED_ML_PATH = /^DAT341_Applied_machine_learning\/Exam\/((?:DIT\d+_)?DAT34\d_[^/]+\.pdf)$/;

/**
 * "DAT341_Applied_machine_learning/Exam/DIT867_DAT341_2023_mar.pdf". The files without a code or a date are something
 * else, and those from before 2022 are the same files as on chalmerstenta.se, which knows their days.
 */
export const readAppliedMlPath: ReadPath = (path) => {
  const name = APPLIED_ML_PATH.exec(path)?.[1] ?? "";
  const file = readFileName([name]);
  return file && file.date >= "2022" ? courseCodesIn(name).map((code) => ({ ...file, code })) : [];
};

/** SKIP, for students of the former IT faculty, whose courses GU and Chalmers share. */
export const skip = githubSource("skip", "skipgu/past-exams", readSkipPath);
/** The teachers' own archive. */
export const dataStructures = githubSource("data-structures", "ChalmersGU-data-structure-courses/past-exams", readDataStructuresPath);
/** The exams of a teacher of the courses in Python. */
export const python = githubSource("python", "jyp/python-courses-exams", readPythonPath);
/** The teachers' own archive. */
export const advancedPython = githubSource("advanced-python", "cse-chalmers-gu-python/chalmers-advanced-python", readAdvancedPythonPath);
/** The teachers' own archives, each of one course. */
export const scientificPython = githubSource("scientific-python", "Micket/pycourse", readScientificPythonPath);
export const dslsOfMath = githubSource("dsls-of-math", "DSLsofMath/DSLsofMath", readDslPath);
export const functionalProgramming = githubSource("functional-programming", "teach-afp/www", readAfpPath);
export const programmingLanguages = githubSource("programming-languages", "teach-plt/www", readPltPath);
export const vectorFields = githubSource("vector-fields", "physics-chalmers/ffm234", readVectorFieldsPath);
/** The notes of a student, with the exams in applied machine learning. */
export const appliedMachineLearning = githubSource("applied-machine-learning", "tianshuoxiao/Chalmers", readAppliedMlPath);
