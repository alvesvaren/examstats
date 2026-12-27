import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  courseCodesIn,
  examFilesIn,
  knownDate,
  pairFiles,
  readFileName,
  readMockName,
  type LinkedFile,
  type LinkedMock,
} from "./file-name.ts";

const paper = { hasPaper: true, hasSolution: false };
const solution = { hasPaper: false, hasSolution: true };
const both = { hasPaper: true, hasSolution: true };

const file = (url: string, content: typeof paper): LinkedFile => ({ code: "ABC123", date: "2023-03-15", kind: "exam", url, ...content });
const pair = (...files: LinkedFile[]) => pairFiles(files).map((p) => [p.paper, p.solution]);

const read = (name: string): LinkedFile => ({ ...readFileName([name])!, code: "ABC123", url: name });

// "291024" can only be 2024-10-29 until 2029.
beforeAll(() => vi.useFakeTimers({ now: new Date("2026-12-01") }));
afterAll(() => vi.useRealTimers());

/** The dates that `names` of one file say. */
const dates = (...names: string[]) => {
  const { date, otherDate } = readFileName(names)!;
  return [date, otherDate];
};

describe("readFileName", () => {
  // Names from the archives of K-sektionen and V-sektionen.
  it.each([
    ["230315.pdf", "2023-03-15", paper],
    ["220411_tes.pdf", "2022-04-11", paper],
    ["240314_tentates.pdf", "2024-03-14", paper],
    ["230823_tes.docx", "2023-08-23", paper],
    ["SAT_231027 (2).pdf", "2023-10-27", paper],
    ["Tentamen-201026.pdf", "2020-10-26", paper],
    ["ACE185_tentamen2020_08_23.pdf", "2020-08-23", paper],
    ["KTK012_30_05_2024_tes.pdf", "2024-05-30", paper],
    ["Exam ACE130_January 4, 2024.pdf", "2024-01-04", paper],
    ["MVE461_tenta_291024.pdf", "2024-10-29", paper],
    ["Klimatskal-Tentamen BOM265 Juni 2022.pdf", "2022-06", paper],
    ["MVE515_tenta-aug24.pdf", "2024-08", paper],
    ["tenta-fri Jan 15- 2016 - facit.pdf", "2016-01-15", solution],
    ["tenta Oct 24th 2022.pdf", "2022-10-24", paper],
    ["Tentamen Aug 20, kl 14 2021.pdf", "2021", paper],
    ["exam_04_06_2023.pdf", "2023-06-04", paper],
    ["tentamen april 24.pdf", "2024-04", paper],
    ["mve630 svar till tent jan 22-2.pdf", "2022-01", solution],
    ["svartentamenjan19korr.pdf", "2019-01", solution],
    ["solutionstmv138aug19.pdf", "2019-08", solution],
    ["MVE585_Tentamen_2508.pdf", "2025-08", paper],
    ["temve34020250818.pdf", "2025-08-18", paper],
    ["famve34020250818.pdf", "2025-08-18", solution],
    ["telma20201029LMA212.pdf", "2020-10-29", paper],
    ["2026_mars_ex_final.pdf", "2026-03", paper],
    ["DAT670_Exam-HT25B.pdf", "2025", paper],
    ["BOM210 Exam 2023 with answers.pdf", "2023", both],
    ["BOM210 Exam 2024 without answers Final.pdf", "2024", paper],
    ["Tentamen_2024_01_13_utan_lösning.pdf", "2024-01-13", paper],
    ["MVE492 tenta 08012026.pdf", "2026-01-08", paper],
    ["2024-03-14 mve535 tentamen 1 fm - med formelbladet.pdf", "2024-03-14", paper],
    ["2026-april_TMV137_Tentamen.pdf", "2026-04", paper],
    ["mve535 tentamen 2022 Aug 23 em.pdf", "2022-08-23", paper],
    ["MVE155MSG200March2026WithSolutions.pdf", "2026-03", both],
    ["Tentamen Matematisk statistik 2022-08-20.pdf", "2022-08-20", paper],
    ["Projektledning tenta 2022-03-15.pdf", "2022-03-15", paper],
    ["Matematisk modellering tentamen 20230315.pdf", "2023-03-15", paper],
    ["Demografi tenta 230315.pdf", "2023-03-15", paper],
    ["tenta1 mars 2023.pdf", "2023-03", paper],
    ["tenta5juni2018.pdf", "2018-06-05", paper],
    ["Tenta2020marsMC_withSwedish.pdf", "2020-03", paper],
    ["t_2024_05_27 2024-05-27 (lösningsförslag i tesen)", "2024-05-27", both],
    ["200112xx-tenta.pdf", "2001-12", paper],
    ["tenta202408.pdf", "2024-08", paper],
    ["TentamenKOK081240529_SVAR.pdf", "2024-05-29", solution],
    ["ALA_a2010.17.08.pdf", "2010-08-17", paper],
    ["tenta_220411_loes.pdf", "2022-04-11", solution],
    ["Lsgt20191012.pdf", "2019-10-12", solution],
    ["MMS075_Statistical_modeling_Exam_2020_03_16.pdf", "2020-03-16", paper],
    ["Tenta 2012-10.pdf", "2012-10", paper],
    ["MVE650_Statistik_och_sannolikhet___Tenta_1_2024-1.pdf", "2024", paper],
    ["tenta_MMGF20_juni_2026.pdf", "2026-06", paper],
    ["210817_beräkning_svar.pdf", "2021-08-17", solution],
    ["exam04Apri23.pdf", "2023-04-04", paper],
    ["exam10Jan23.pdf", "2023-01-10", paper],
    ["Tenta 1 mars 2023.pdf", "2023-03-01", paper],
    ["Exam_marked_2022.pdf", "2022", paper],
    ["Lösningar och svar 230315.pdf", "2023-03-15", solution],
    ["Exam-2023-01-12-with-full-solutions.pdf", "2023-01-12", both],
    ["Tenta 2023-01-12 inkl. lösningar.pdf", "2023-01-12", both],
    ["TMA970tentaokt23.pdf", "2023-10", paper],
    ["MVE595 - 25 augusti, 2023.pdf", "2023-08-25", paper],
    ["june_solns_2022.pdf", "2022-06", solution],
    ["MVE630 svar augusti 24.pdf", "2024-08", solution],
    ["Loesningar_jan_2026.pdf", "2026-01", solution],
    ["lsnMVE013_605_231023.pdf", "2023-10-23", solution],
    ["230315_Lösning.pdf", "2023-03-15", solution],
    ["220822_losningsforslag.pdf", "2022-08-22", solution],
    ["210104_ans.pdf", "2021-01-04", solution],
    ["KRT-tenta_150117_l_sningar.pdf", "2015-01-17", solution],
    ["Tentamen_Fysik_2024-01-10_FACIT.pdf", "2024-01-10", solution],
    ["Lösningsförslag tentamen 18 mars 2022.pdf", "2022-03-18", solution],
    ["BOM225-April Re-exam-13Apr2022- Answer key.pdf", "2022-04-13", solution],
    ["2012-01-9-answers.pdf", "2012-01-09", solution],
    ["230405_lös+tes.pdf", "2023-04-05", both],
    ["240607_Answers+these.pdf", "2024-06-07", both],
    ["210116_exam+solutions.pdf", "2021-01-16", both],
    ["190821_tes_facit.pdf", "2019-08-21", both],
    ["220104_tes_med_lösningar.pdf", "2022-01-04", both],
    ["KBT192 Exam 2020-10-27 w solutions.pdf", "2020-10-27", both],
    ["Tentamen geoteknik grundkurs BOM355 20201026_med lösningsförslag.pdf", "2020-10-26", both],
    ["BOM320 och BOM365 tenta del BA 2022-01-10 med EXEMPEL PÅ LÖSNING.pdf", "2022-01-10", both],
  ])("reads %s", (name, date, content) => {
    expect(readFileName([name])).toMatchObject({ date, kind: "exam", ...content });
  });

  it("reads a quiz", () => {
    expect(readFileName(["Dugga 280921_sol.pdf"])).toMatchObject({ date: "2021-09-28", kind: "quiz", ...solution });
  });

  it("reads the date from each name of a file, and lets one settle the other", () => {
    expect(dates("exam14Jan25.pdf", "January 2025")).toEqual(["2025-01-14", undefined]);
    expect(dates("tenta271018_sols-1.pdf", "Oktober 2018")).toEqual(["2018-10-27", undefined]);
    expect(dates("2018nov.pdf", "Tenta 181101")).toEqual(["2018-11-01", undefined]);
    expect(dates("tenta201011.pdf", "Oktober 2011")).toEqual(["2011-10-20", undefined]);
    expect(dates("tenta180820.pdf")).toEqual(["2018-08-20", "2020-08-18"]);
    expect(dates("20071022-tenta.pdf")).toEqual(["2007-10-22", undefined]);
  });

  it("takes a date beside the names for what they lack, and not for a sign of an exam", () => {
    expect(readFileName(["Tenta 2018 - November.pdf"], "2018-11-01")!.date).toBe("2018-11-01");
    expect(readFileName(["tenta_201011.pdf"], "2011-10")!.date).toBe("2011-10-20");
    expect(readFileName(["Tenta 2023-01-12.pdf"], "2022-08-20")!.date).toBe("2023-01-12");
    expect(readFileName(["tes"], "2023-04-26")!.date).toBe("2023-04-26");
    expect(readFileName(["repetition.pdf"], "2026-10-29")).toBeNull();
    const twoYears = { date: "2026-01-17", otherDate: "2025-01-17" };
    expect(readFileName(["Tentamen_2025_january.pdf"], "Exam 17/1/2026")).toMatchObject(twoYears);
    expect(readFileName(["Tentamen_2025_january.pdf", "20260117"])).toMatchObject(twoYears);
    expect(readFileName(["Tenta feb 2023.pdf"], "29/2/2024")).not.toHaveProperty("otherDate");
    expect(readFileName(["tma043_ht13_deltenta210913.pdf"])).toMatchObject({ date: "2013-09-21" });
    expect(readFileName(["tma043_ht13_tenta150114.pdf"])).toMatchObject({ date: "2014-01-15" });
    expect(readFileName(["tmv142186_vt15_tenta210315.pdf"])).toMatchObject({ date: "2015-03-21" });
    expect(readFileName(["tenta_ht20_202101.pdf"])).toMatchObject({ date: "2021-01" });
    expect(readFileName(["Exam SEE015_2021_January14.pdf"])).not.toHaveProperty("otherDate");
    // Eight digits, or a day with its whole year beside, are clearer than six.
    expect(readFileName(["Tentamen_21032019.pdf", "210319"], "Tenta_210319")).toMatchObject({ date: "2019-03-21" });
    expect(readFileName(["tenta-13dec19.pdf"], "tentatesen 2013-12-19")).toMatchObject({ date: "2013-12-19" });
    expect(readFileName(["Lsg140101.pdf"], "14 januari 2014")).toMatchObject({ date: "2014-01-01", otherDate: "2014-01-14" });
    expect(readFileName(["2011-12-nosol.pdf"], "2012-12-10 went through last year's exam")).toMatchObject({ date: "2011-12" });
    expect(readFileName(["15-exam-sol.pdf"], "The exam took place 2017-01-09")).toBeNull();
    expect(readFileName(["14-Reexam.pdf"], "2017-01-09")).toBeNull();
    expect(readFileName(["17-exam.pdf", "Trial exam (January 2018)"])).toMatchObject({ date: "2018-01" });
    expect(readFileName(["tenta201708.pdf", "extenta"])).toMatchObject({ date: "2017-08" });
    // "16-01-04" settles what six digits mean, and the same six digits do not.
    expect(readFileName(["tenta_160104_lsg.pdf"], "16-01-04 tenta_160104.pdf")!.otherDate).toBeUndefined();
    expect(readFileName(["tenta_160104_lsg.pdf"], "tenta_160104.pdf")!.otherDate).toBe("2004-01-16");
    expect(readFileName(["tes"])).toBeNull();
  });

  it("reads letters that macOS splits from their accents", () => {
    expect(readFileName(["230315_Lösning.pdf".normalize("NFD")])).toMatchObject(solution);
  });

  it.each([
    "._Tes_2020-10.pdf",
    "20160303082605948.pdf",
    "Övningstentamen 20230216.pdf",
    "Tenta_2016-02-22_exempel.pdf",
    "Rättningsunderlag 190611 inneklimatdelen BOM265.pdf",
    "MVE760-20260518Kedjeregeln.pdf",
    "Intresseanmälan examensarbete 2027.pdf",
    "tentaräkning20210305.mp4",
    "ten_ovn_losn_2022.pdf",
    "2023-08-22 mve535 tentamen 3 em - resultat.pdf",
    "tenta221016_figurL1.pdf",
    "Statistik för tenta 2022-08-20.pdf",
    "Tentastatistik 2022-08-20.pdf",
    "Projektrapport 2022-03-15 exam.pdf",
    "Modelltenta 2022-03-15.pdf",
    "2026-08-26-student-answers.pdf",
    "Exam 2017-10-27 S53.pdf",
    "Svarsblanketter_2026_04_08.pdf",
    "Formula_sheet_MMS075_exam_2020_03_16.pdf",
    "coverpageExamOct2026.pdf",
    "exam_october29.pdf",
    "mve630 svar till extra flervariabel ht21.pdf",
    "DATX11-VT26-27_Digital_tentamen.pdf",
    "Lösningar RÖ2 VT25.pdf",
    "Tentamensregler HT24.pdf",
    "lasanvisningar-vt10.pdf",
    "exambeskrivning mve575 ht19.pdf",
    "Provdugga_1_2018.pdf",
    "MVE465_2018 traningstenta.pdf",
    "Exams for SEF 2010-2015.pdf",
    "BOM205-formelsamling.pdf",
    "Teorifrågor SAT.apkg",
    "TMA982_F8_2025.pdf",
    "Fö 52_260220.pdf",
  ])("does not take %s for an exam", (name) => {
    expect(readFileName([name])).toBeNull();
  });
});

describe("readFileName of a day in both orders", () => {
  it("keeps both days when the words beside the file have its digits the other way around", () => {
    expect(readFileName(["losn051021.pdf"], "211005 och")).toMatchObject({ date: "2005-10-21", otherDate: "2021-10-05" });
  });
});

describe("readFileName with text beside the file", () => {
  it("reads a month with a two-digit year in the text, and takes that year before the term in the name", () => {
    expect(readFileName(["lösningar"], "Här är tentan från den 29 oktober 26 med")?.date).toBe("2026-10-29");
    expect(readFileName(["sol-tenta1-VT21.pdf"], "2022: Exam and")?.date).toBe("2022");
  });

  it("keeps both days when two names of a file have the day and the month the other way around", () => {
    expect(dates("MVE335 tenta 01082026.pdf", "8012026")).toEqual(["2026-08-01", "2026-01-08"]);
    expect(dates("exam_04_06_2023.pdf")).toEqual(["2023-06-04", undefined]);
  });
});

describe("knownDate", () => {
  it("keeps the part of a date that can be true", () => {
    expect(knownDate("2025", "02", "30")).toBe("2025-02");
    expect(knownDate("2022", "03", "99")).toBe("2022-03");
    expect(knownDate("2012", "xx", "xx")).toBe("2012");
    expect(knownDate("2025", "13", "01")).toBe("2025");
    expect(knownDate("2024", "02", "29")).toBe("2024-02-29");
  });
});

describe("courseCodesIn", () => {
  it("finds every code, however it is written", () => {
    expect(courseCodesIn("BOM325_BOM370 Hydrogeologi")).toEqual(["BOM325", "BOM370"]);
    expect(courseCodesIn("LKt084- Industriell kemi, DAT 455")).toEqual(["LKT084", "DAT455"]);
    expect(courseCodesIn("Exam 2020-10-27")).toEqual([]);
  });
});

const countIn = (name: string, ...folders: string[]) => examFilesIn([{ name, url: name }], ["Reglerteknik ESS017", ...folders]).length;

describe("examFilesIn", () => {
  it("takes a file named by its date for an exam, unless it is among notes", () => {
    expect(countIn("150928-page1.pdf")).toBe(1);
    expect(countIn("150928-page1.pdf", "Föreläsningsanteckningar", "2015")).toBe(0);
    expect(countIn("Tenta 150928.pdf", "Föreläsningsanteckningar")).toBe(1);
    expect(countIn("150928.pdf", "Övningar", "Gamla tentor")).toBe(1);
  });

  it("reads a mock by its own name only", () => {
    expect(countIn("Övningstenta 1.pdf")).toBe(1);
    expect(countIn("Tentamen 1.pdf", "Övningstentor")).toBe(0);
  });
});

/** The dates of the files in one folder. */
const datesInFolder = (...names: string[]) =>
  examFilesIn(
    names.map((name) => ({ name, url: name })),
    ["KAA095"],
  ).map(({ date, otherDate }) => [date, otherDate]);

describe("dates of six digits in a folder", () => {
  it("have the year first when the other names of the folder do", () => {
    expect(datesInFolder("090112_tes.pdf", "090527_tes.pdf")[0]).toEqual(["2009-01-12", undefined]);
    expect(datesInFolder("tenta 090112.pdf", "tenta 270509.pdf")[0]).toEqual(["2009-01-12", "2012-01-09"]);
    expect(datesInFolder("090112_tes.pdf")).toEqual([["2009-01-12", "2012-01-09"]]);
  });
});

describe("pairFiles", () => {
  it("prefers other solutions to a link that gives the exam as its own solutions", () => {
    expect(pair(file("exam", paper), file("exam", solution), file("solution", solution))).toEqual([["exam", "solution"]]);
  });

  it("shares solutions without a variant between the exams of the day", () => {
    const files = [
      { ...file("johanneberg", paper), variant: "Johanneberg" },
      { ...file("lindholmen", paper), variant: "Lindholmen" },
      file("solution", solution),
    ];
    expect(pair(...files)).toEqual([
      ["johanneberg", "solution"],
      ["lindholmen", "solution"],
    ]);
  });

  it("puts the solutions with their exam, and uses a file with both only for what no other file has", () => {
    expect(pair(file("tes", paper), file("losning", solution))).toEqual([["tes", "losning"]]);
    expect(pair(file("both", both))).toEqual([["both", "both"]]);
    expect(pair(file("both", both), file("tes", paper))).toEqual([["tes", "both"]]);
  });

  it("keeps solutions without their exam", () => {
    expect(pair(file("losning", solution))).toEqual([[null, "losning"]]);
  });

  it("keeps the exams of different courses and days apart", () => {
    const files = [file("a", paper), { ...file("b", solution), code: "ABC124" }, { ...file("c", solution), date: "2023-06-01" }];
    expect(pair(...files)).toEqual([
      ["a", null],
      [null, "b"],
      [null, "c"],
    ]);
  });

  it("tells exams of the same day or month apart by their time, letter or number", () => {
    const [morning, afternoon, solved] = [
      "2024-03-14 mve535 tentamen 1 fm.pdf",
      "2024-03-14 mve535 tentamen 2 em.pdf",
      "2024-03-14 mve535 em lösning.pdf",
    ];
    expect(pairFiles([morning, afternoon, solved].map(read))).toMatchObject([
      { variant: "FM", paper: morning, solution: null },
      { variant: "EM", paper: afternoon, solution: solved },
    ]);
    const subjects = ["2020-04-06 Tenta BA.pdf", "2020-04-06 Tenta BF.pdf", "2020-04-06 Byggnadsfysik lösning.pdf"];
    expect(pairFiles(subjects.map(read))).toMatchObject([
      { variant: "BA", solution: null },
      { variant: "BF", solution: subjects[2] },
    ]);
    const letters = ["Tenta A mars 2023.pdf", "Tenta B mars 2023.pdf", "Tenta B mars 2023 lösning.pdf"];
    expect(pair(...letters.map(read))).toEqual([
      [letters[0], null],
      [letters[1], letters[2]],
    ]);
  });

  it("pairs a numbered exam with solutions that leave the number out", () => {
    const names = ["Tentamen 1 2023-03-14.pdf", "Lösning 2023-03-14.pdf"];
    expect(pair(...names.map(read))).toEqual([names]);
    const listed = ["tenta-6 2022-01-04.pdf", "2022-01-04 omtenta1 facit.pdf"];
    expect(pair(...listed.map(read))).toEqual([listed]);
    const parts = ["MVE545-191011.pdf", "Lösningar del 1 - 191011.pdf", "Svar del 2-191011.pdf"];
    expect(pair(...parts.map(read))).toEqual([[parts[0], parts[1]]]);
    const quizzes = ["dugga_251002a.pdf", "dugga_251002a_losn.pdf", "dugga_251002_b.pdf"];
    expect(pair(...quizzes.map(read))).toEqual([
      [quizzes[0], quizzes[1]],
      [quizzes[2], null],
    ]);
    const days = ["Tenta 2 juni 2023.pdf", "Lösning 2 juni 2023.pdf"];
    expect(pair(...days.map(read))).toEqual([days]);
  });

  it("tells exams of the same year apart by the rest of their names", () => {
    const names = ["tenta1-VT21.pdf", "tenta1-VT21-sol.pdf", "sol-tenta2-VT21.pdf"];
    const numbered = ["TMA976_2020_Tenta3.pdf", "LösningsförslagTMA976_2020-2021_Tenta3.pdf"];
    expect(pair(...numbered.map(read))).toEqual([numbered]);
    const files = names.map((name) => ({ ...readFileName([name.replace("VT21", "2021")])!, code: "TMA373", url: name }));
    expect(pair(...files)).toEqual([
      ["tenta1-VT21.pdf", "tenta1-VT21-sol.pdf"],
      [null, "sol-tenta2-VT21.pdf"],
    ]);
  });
});

const PRACTICE_QUIZ = { kind: "mock-quiz" };

describe("readMockName", () => {
  // The names of files and of the links to them, from Canvas, the department of mathematics and ftek.se.
  it.each([
    [["MVE606:MVE775 Övningstenta 1.pdf", "Övningstenta 1"], { date: null, variant: "1", ...paper }],
    [["MVE606:MVE775 Övningsdugga 1A Lösningar (kopia).pdf", "Lösningar 1A"], { ...PRACTICE_QUIZ, variant: "1A", ...solution }],
    [["oevnten24.pdf", "Övningstenta september 2024"], { date: "2024-09", ...paper }],
    [["Dugga_2012.pdf", "Övningstenta september 2012"], { kind: "mock-exam", date: "2012-09" }],
    [["Exempeltenta_ 1_HT_19.pdf"], { date: "2019", variant: "1" }],
    [["MVE580-2025-exempeltenta-1-inkl-losn.pdf"], { date: "2025", variant: "1", ...both }],
    [["mve545 övnings tentamen 4 - 2024-05-14 utan facit.pdf"], { date: "2024-05-14", variant: "4", ...paper }],
    [["svarovningstent1dec18.pdf", "lösningar"], { date: "2018-12", variant: "1", ...solution }],
    [["ovningstentnr2jan19.pdf", "tes"], { date: "2019-01", variant: "2", ...paper }],
    [["provtenta5.pdf", "Exempeltenta 1"], { date: null, variant: "1" }],
    [["Övningstenta-H20-facit.pdf"], { date: "2020", ...solution }],
    [["Link", "Typtenta med lösningsförslag"], { date: null, ...both }],
    [["ModelExamII-revised.pdf", "Model Exam II"], { variant: "2" }],
    [["trialExamA-Solutions.pdf"], { variant: "A", ...solution }],
    [["EXtntMVE021_VT17.pdf", "tentamen"], { date: "2017", ...paper }],
    [["tenta-example3.pdf", "tenta 2"], { variant: "2", ...paper }],
    [["exam-example-no-facit.pdf", "tenta 1 w/o answers"], { variant: "1", ...paper }],
    [["LosnOvnDugg3.pdf", "LösnÖvnDugg3"], { ...PRACTICE_QUIZ, variant: "3", ...solution }],
    [["PracticeExamSolutionv2.pdf"], { variant: undefined, ...solution }],
    [["exam_exercises.pdf", "Mock exam(solution included)"], both],
    [["tDemoTentaD02.pdf", "tenta"], { variant: undefined }],
    [["Exempel på Sals-Dugga 1.pdf"], { ...PRACTICE_QUIZ, variant: "1" }],
    [["LösningarModellExamen_1_Ver2.pdf", "Lösningar"], { variant: "1", ...solution }],
    [["odematmod_2026_modelltenta1.pdf"], { date: "2026", variant: "1" }],
    [["Övningstenta 2 maj 2023.pdf"], { date: "2023-05-02", variant: undefined }],
    [["Andravningstentamen.pdf", "andra övningstentamen"], { variant: "2" }],
    [["Övningstenta 10.pdf"], { variant: "10" }],
    [["Övningstenta_01.pdf"], { variant: "1" }],
    [["Övningstenta 24.pdf"], { variant: undefined }],
    [["Övningstenta 12 maj 2023.pdf"], { variant: undefined }],
    [["Övningstenta 12:e maj 2023.pdf"], { variant: undefined }],
    [["Övningstenta 12 05 2023.pdf"], { date: "2023-05-12", variant: undefined }],
    [["ovningstenta18.pdf"], { variant: undefined }],
    [["Övningstenta nr12.pdf"], { variant: "12" }],
    // The year of the mock, and not its number.
    [["oevnten15.pdf", "Övningstenta september 2015"], { date: "2015-09", variant: undefined }],
    [["Övningstenta i matematik.pdf"], { variant: undefined }],
  ])("reads %j", (names, said) => expect({ variant: undefined, ...readMockName(names) }).toMatchObject({ kind: "mock-exam", ...said }));

  it.each([
    ["Tentamen_2025_01_18_med_lösningar.pdf"],
    ["Övningstenta-H20-facit-del1.mp4"],
    ["Exempel tentamensuppgifter sekvensnät.pdf"],
    ["exempeltentamensuppgifterjan.pdf"],
    ["mve545 tentamen övnings frågor - G nivån.pdf"],
    ["matfys_-_exempel_tentor.pdf"],
    ["Extra tentamensuppg flera variabler mve630 ht21.pdf", "exempel"],
    ["svar till tentexempel derivatorxx.pdf", "svar till derivatasamlingen"],
    ["Modeling and simulation exam.pdf"],
    ["exam-plt-2017-3.pdf", "example exam"],
  ])("leaves out %s", (...names) => expect(readMockName(names)).toBeNull());

  it("reads the line before a link that says nothing itself, up to the next exam on it", () => {
    expect(readMockName(["Lösningar"], "Övningstenta 1")).toMatchObject({ variant: "1", ...solution });
    expect(readMockName(["Andravningstentamenlosningar.pdf"], "En andra övningstentamen med")).toMatchObject({ variant: "2", ...solution });
    expect(readMockName([], "Exempeltenta 2023, med lösningar,")).toMatchObject({ date: "2023", ...both });
    expect(readMockName([], "A trial exam is available here, with suggested solutions")).toMatchObject(solution);
    expect(readMockName([], "Practice exam and the old exam:")).toBeNull();
    expect(readMockName([], "Övningstentor med lösningar")).toBeNull();
  });
});

const mock = (page: string, name: string): LinkedMock => ({ ...readMockName([name])!, code: "ABC123", url: `${page}/${name}`, page });

/** A link with `text` to the mock at `url`. */
const link = (url: string, text: string): LinkedMock => ({ ...readMockName([url, text])!, code: "TDA362", url, page: "2025" });

const solved = (...names: string[]) => pairFiles(names.map((name) => mock("", name))).map((p) => [p.variant, p.date, p.solution !== null]);

describe("pairFiles of mocks", () => {
  it("pairs by number and year on one page, and keeps the first page with both", () => {
    const files = [
      mock("2026", "Övningstenta 1.pdf"),
      mock("2025", "Övningstenta 1.pdf"),
      mock("2025", "Övningstenta 1 lösningar.pdf"),
      mock("2025", "Övningstenta 2 lösningar.pdf"),
      mock("2024", "Övningstenta 2.pdf"),
      mock("2024", "Övningstenta 2 2023.pdf"),
    ];
    expect(pairFiles(files).map((p) => [p.variant, p.date, p.paper, p.solution])).toEqual([
      ["1", null, "2025/Övningstenta 1.pdf", "2025/Övningstenta 1 lösningar.pdf"],
      ["2", null, null, "2025/Övningstenta 2 lösningar.pdf"],
      ["2", "2023", "2024/Övningstenta 2 2023.pdf", null],
    ]);
  });

  it("takes the mock of the newest page with its solutions, also when an older one lists it twice", () => {
    // From the pages of MVE655, whose three papers are the same.
    const files = ["41591", "16042/a", "16042/b"].flatMap((folder) =>
      ["Övningstenta.pdf", "Övningstenta lösningar.pdf"].map((name) => ({ ...mock(folder.slice(0, 5), name), url: `${folder}/${name}` })),
    );
    // The two of the older page have a line each.
    const listed = files.map((one) => (one.hasPaper ? one : { ...one, isOnLine: true as const }));
    expect(pairFiles(listed)).toMatchObject([{ paper: "41591/Övningstenta.pdf", solution: "41591/Övningstenta lösningar.pdf" }]);
  });

  it("gives a paper without answers one row with the other copy, which has them", () => {
    // From the page of TDA362 of 2025.
    const withAnswers = [link("exam-example.pdf", "tenta 1"), link("tenta-example2.pdf", "tenta 3")];
    const without = [link("exam-example-no-facit.pdf", "tenta 1 w/o answers"), link("tenta-example2-no-facit.pdf", "tenta 3 w/o answers")];
    expect(pairFiles([...withAnswers, ...without])).toMatchObject([
      { variant: "1", paper: "exam-example-no-facit.pdf", solution: "exam-example.pdf" },
      { variant: "3", paper: "tenta-example2-no-facit.pdf", solution: "tenta-example2.pdf" },
    ]);
    // From the page of TDA293 of 2015, where only the line of the second link has a year.
    const trial = link("trialExamA.pdf", "without solutions");
    const solvedTrial = { ...link("trialExamA-Solutions.pdf", "with solutions"), date: "2015" };
    expect(pairFiles([trial, solvedTrial])).toMatchObject([
      { date: "2015", paper: "trialExamA.pdf", solution: "trialExamA-Solutions.pdf" },
    ]);
    expect(pairFiles([{ ...trial, date: "2014" }, solvedTrial])).toHaveLength(2);
    // Any of two other copies can be the one with answers.
    const unclear = pairFiles([...withAnswers, link("exam-example4.pdf", "tenta 1"), ...without]).filter((p) => p.variant === "1");
    expect(unclear.map((p) => p.solution)).toEqual([null, null, null]);
  });

  it("keeps each of several mocks with the same number that have their solutions in them", () => {
    const names = ["Övningstenta med lösningar.pdf", "Exempeltenta med lösningar.pdf"];
    expect(pairFiles(names.map((name) => mock("", name))).map((p) => [p.paper, p.solution])).toEqual(
      names.map((name) => [`/${name}`, `/${name}`]),
    );
  });

  it("keeps each of several mocks with the same number, without the solutions that can be of any of them", () => {
    const quiz = (url: string) => ({ ...mock("", "Övningsdugga 1.pdf"), url });
    expect(pairFiles([quiz("a"), quiz("b"), mock("", "Lösning övningsdugga 1.pdf")])).toMatchObject([
      { paper: "a", solution: null },
      { paper: "b", solution: null },
    ]);
  });

  it("tells mocks of the same year apart by their days, on every page that has them", () => {
    // From the pages of MVE635 of 2024 and 2025.
    const [april, may, nextMay] = ["Exempeltenta 2024-04-27.pdf", "Exempeltenta 2024-05-18.pdf", "Exempeltenta 2025-05-23.pdf"];
    const files = [mock("2025", nextMay), mock("2025", may), mock("2024", may), mock("2024", april)];
    expect(pairFiles([...files, mock("2024", "Exempeltenta 2024-04-27 lösningar.pdf")])).toMatchObject([
      { date: "2025", paper: `2025/${nextMay}` },
      { date: "2024-05-18", paper: `2025/${may}` },
      { date: "2024-04-27", paper: `2024/${april}`, solution: "2024/Exempeltenta 2024-04-27 lösningar.pdf" },
    ]);
  });

  it("takes a mock of a year for the only one of that year on the other pages, which can say its month", () => {
    // From the pages of TMA970.
    const files = [mock("2025", "Övningstenta 2016.pdf"), mock("2024", "Övningstenta september 2016.pdf")];
    expect(pairFiles(files)).toMatchObject([{ date: "2016", paper: "2025/Övningstenta 2016.pdf" }]);
    const withOther = [...files, mock("2024", "Övningstenta oktober 2016.pdf")];
    expect(pairFiles(withOther).map((p) => p.date)).toEqual(["2016", "2016-09", "2016-10"]);
    const withBoth = [...files, mock("2025", "Exempeltenta september 2016.pdf")];
    expect(pairFiles(withBoth).map((p) => p.date)).toEqual(["2016", "2016-09"]);
  });

  it("gives a file one row, with the number that any link to it says", () => {
    // From a page of LMA515, which links to its mock twice.
    const said = [
      ["exempeldugga", "exdugga.pdf"],
      ["Exempeldugga 1", "exdugga.pdf"],
      ["exempeldugga lösningar", "losn.pdf"],
    ] as const;
    expect(pairFiles(said.map(([name, url]) => ({ ...mock("1011", name), url })))).toEqual([
      { code: "ABC123", date: null, kind: "mock-quiz", variant: "1", paper: "exdugga.pdf", solution: "losn.pdf" },
    ]);
  });

  it("gives a file one row, with the day that any link to it says", () => {
    const [may, onlyYear, august] = ["Övningstenta 2016-05-14.pdf", "Övningstenta 2016.pdf", "Övningstenta 2016-08-20.pdf"];
    const files = [{ ...mock("", onlyYear), url: `/${may}` }, mock("", may), mock("", august)];
    expect(pairFiles(files).map((p) => [p.date, p.paper])).toEqual([
      ["2016-05-14", `/${may}`],
      ["2016-08-20", `/${august}`],
    ]);
  });

  it("gives solutions without a number or year to the only mock that they can be of", () => {
    expect(solved("Övningstenta 1 2016.pdf", "Övningstenta 1 2016-05-14 lösningar.pdf")).toEqual([["1", "2016", true]]);
    expect(solved("Övningstenta 1 2016-05-14.pdf", "Övningstenta 1 2016 lösningar.pdf")).toEqual([["1", "2016", true]]);
    expect(solved("Exempeltenta 1 HT19.pdf", "Lösningar-exempeltenta1.pdf")).toEqual([["1", "2019", true]]);
    expect(solved("övningstenta.pdf", "övningstenta1_lösningar.pdf", "övningstenta2.pdf")).toEqual([
      [undefined, null, true],
      ["2", null, false],
    ]);
    expect(solved("Model Exam II.pdf", "Model Exam III.pdf", "Model Exam solutions.pdf")).toEqual([
      ["2", null, false],
      ["3", null, false],
      [undefined, null, true],
    ]);
  });
});

describe("readFileName of files that are no exams", () => {
  it.each(["PM_6_2018.pdf", "Tentamensbeskrivning 2012.pdf", "typdugga1_2010.pdf", "EXtntMVE021_VT17.pdf", "trial_exam_2018.pdf"])(
    "leaves out %s",
    (name) => expect(readFileName([name], "20180217: Här kommer vecko-PM6")).toBeNull(),
  );
});
