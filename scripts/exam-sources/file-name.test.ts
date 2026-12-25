import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { courseCodesIn, examFilesIn, knownDate, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";

const paper = { hasPaper: true, hasSolution: false };
const solution = { hasPaper: false, hasSolution: true };
const both = { hasPaper: true, hasSolution: true };

const file = (url: string, content: typeof paper): LinkedFile => ({ code: "ABC123", date: "2023-03-15", kind: "exam", url, ...content });
const pair = (...files: LinkedFile[]) => pairFiles(files).map((p) => [p.paper, p.solution]);
const read = (name: string): LinkedFile => ({ ...readFileName([name])!, code: "ABC123", url: name });

// "291024" can only be 2024-10-29 until 2029.
beforeAll(() => vi.useFakeTimers({ now: new Date("2026-12-01") }));
afterAll(() => vi.useRealTimers());

const dates = (...names: string[]) => {
  const { date, otherDate } = readFileName(names)!;
  return [date, otherDate];
};

describe("readFileName", () => {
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

  it("reads quizzes, NFD accents, and settles ambiguous dates across multiple names or beside text", () => {
    expect(readFileName(["Dugga 280921_sol.pdf"])).toMatchObject({ date: "2021-09-28", kind: "quiz", ...solution });
    expect(readFileName(["230315_Lösning.pdf".normalize("NFD")])).toMatchObject(solution);

    expect(dates("exam14Jan25.pdf", "January 2025")).toEqual(["2025-01-14", undefined]);
    expect(dates("tenta271018_sols-1.pdf", "Oktober 2018")).toEqual(["2018-10-27", undefined]);
    expect(dates("2018nov.pdf", "Tenta 181101")).toEqual(["2018-11-01", undefined]);
    expect(dates("tenta201011.pdf", "Oktober 2011")).toEqual(["2011-10-20", undefined]);
    expect(dates("tenta180820.pdf")).toEqual(["2018-08-20", "2020-08-18"]);
    expect(dates("20071022-tenta.pdf")).toEqual(["2007-10-22", undefined]);
    expect(dates("MVE335 tenta 01082026.pdf", "8012026")).toEqual(["2026-08-01", "2026-01-08"]);
    expect(dates("exam_04_06_2023.pdf")).toEqual(["2023-06-04", undefined]);

    const cases: [string[], string | undefined, [string, string | undefined] | null][] = [
      [["Tenta 2018 - November.pdf"], "2018-11-01", ["2018-11-01", undefined]],
      [["tenta_201011.pdf"], "2011-10", ["2011-10-20", undefined]],
      [["Tenta 2023-01-12.pdf"], "2022-08-20", ["2023-01-12", undefined]],
      [["tes"], "2023-04-26", ["2023-04-26", undefined]],
      [["repetition.pdf"], "2026-10-29", null],
      [["Tentamen_2025_january.pdf"], "Exam 17/1/2026", ["2026-01-17", "2025-01-17"]],
      [["Tentamen_2025_january.pdf", "20260117"], undefined, ["2026-01-17", "2025-01-17"]],
      [["Tenta feb 2023.pdf"], "29/2/2024", ["2023-02", undefined]],
      [["tma043_ht13_deltenta210913.pdf"], undefined, ["2013-09-21", undefined]],
      [["tma043_ht13_tenta150114.pdf"], undefined, ["2014-01-15", undefined]],
      [["tmv142186_vt15_tenta210315.pdf"], undefined, ["2015-03-21", undefined]],
      [["tenta_ht20_202101.pdf"], undefined, ["2021-01", undefined]],
      [["Exam SEE015_2021_January14.pdf"], undefined, ["2021-01-14", undefined]],
      [["Tentamen_21032019.pdf", "210319"], "Tenta_210319", ["2019-03-21", undefined]],
      [["tenta-13dec19.pdf"], "tentatesen 2013-12-19", ["2013-12-19", undefined]],
      [["Lsg140101.pdf"], "14 januari 2014", ["2014-01-01", "2014-01-14"]],
      [["2011-12-nosol.pdf"], "2012-12-10 went through last year's exam", ["2011-12", undefined]],
      [["15-exam-sol.pdf"], "The exam took place 2017-01-09", null],
      [["14-Reexam.pdf"], "2017-01-09", null],
      [["17-exam.pdf", "Trial exam (January 2018)"], undefined, ["2018-01", undefined]],
      [["tenta201708.pdf", "extenta"], undefined, ["2017-08", undefined]],
      [["tenta_160104_lsg.pdf"], "16-01-04 tenta_160104.pdf", ["2016-01-04", undefined]],
      [["tenta_160104_lsg.pdf"], "tenta_160104.pdf", ["2016-01-04", "2004-01-16"]],
      [["tes"], undefined, null],
      [["losn051021.pdf"], "211005 och", ["2005-10-21", "2021-10-05"]],
      [["lösningar"], "Här är tentan från den 29 oktober 26 med", ["2026-10-29", undefined]],
      [["sol-tenta1-VT21.pdf"], "2022: Exam and", ["2022", undefined]],
    ];
    for (const [names, beside, expected] of cases) {
      const actual = readFileName(names, beside);
      expect(actual ? [actual.date, actual.otherDate] : null).toEqual(expected);
    }
  });

  it.each([
    ["._Tes_2020-10.pdf", undefined],
    ["20160303082605948.pdf", undefined],
    ["Övningstentamen 20230216.pdf", undefined],
    ["Tenta_2016-02-22_exempel.pdf", undefined],
    ["Rättningsunderlag 190611 inneklimatdelen BOM265.pdf", undefined],
    ["MVE760-20260518Kedjeregeln.pdf", undefined],
    ["Intresseanmälan examensarbete 2027.pdf", undefined],
    ["tentaräkning20210305.mp4", undefined],
    ["ten_ovn_losn_2022.pdf", undefined],
    ["2023-08-22 mve535 tentamen 3 em - resultat.pdf", undefined],
    ["tenta221016_figurL1.pdf", undefined],
    ["Statistik för tenta 2022-08-20.pdf", undefined],
    ["Tentastatistik 2022-08-20.pdf", undefined],
    ["Projektrapport 2022-03-15 exam.pdf", undefined],
    ["Modelltenta 2022-03-15.pdf", undefined],
    ["2026-08-26-student-answers.pdf", undefined],
    ["Exam 2017-10-27 S53.pdf", undefined],
    ["Svarsblanketter_2026_04_08.pdf", undefined],
    ["Formula_sheet_MMS075_exam_2020_03_16.pdf", undefined],
    ["coverpageExamOct2026.pdf", undefined],
    ["exam_october29.pdf", undefined],
    ["mve630 svar till extra flervariabel ht21.pdf", undefined],
    ["DATX11-VT26-27_Digital_tentamen.pdf", undefined],
    ["Lösningar RÖ2 VT25.pdf", undefined],
    ["Tentamensregler HT24.pdf", undefined],
    ["lasanvisningar-vt10.pdf", undefined],
    ["exambeskrivning mve575 ht19.pdf", undefined],
    ["Provdugga_1_2018.pdf", undefined],
    ["MVE465_2018 traningstenta.pdf", undefined],
    ["Exams for SEF 2010-2015.pdf", undefined],
    ["BOM205-formelsamling.pdf", undefined],
    ["Teorifrågor SAT.apkg", undefined],
    ["TMA982_F8_2025.pdf", undefined],
    ["Fö 52_260220.pdf", undefined],
    ["PM_6_2018.pdf", "20180217: Här kommer vecko-PM6"],
    ["Tentamensbeskrivning 2012.pdf", "20180217: Här kommer vecko-PM6"],
    ["typdugga1_2010.pdf", "20180217: Här kommer vecko-PM6"],
    ["EXtntMVE021_VT17.pdf", "20180217: Här kommer vecko-PM6"],
    ["trial_exam_2018.pdf", "20180217: Här kommer vecko-PM6"],
  ])("does not take %s for an exam", (name, beside) => {
    expect(readFileName([name], beside)).toBeNull();
  });
});

const countIn = (name: string, ...folders: string[]) => examFilesIn([{ name, url: name }], ["Reglerteknik ESS017", ...folders]).length;
const datesInFolder = (...names: string[]) =>
  examFilesIn(
    names.map((name) => ({ name, url: name })),
    ["KAA095"],
  ).map(({ date, otherDate }) => [date, otherDate]);

describe("knownDate, courseCodesIn and examFilesIn", () => {
  it("validates dates, extracts course codes, and filters/disambiguates folder files", () => {
    expect([
      knownDate("2025", "02", "30"),
      knownDate("2022", "03", "99"),
      knownDate("2012", "xx", "xx"),
      knownDate("2025", "13", "01"),
      knownDate("2024", "02", "29"),
    ]).toEqual(["2025-02", "2022-03", "2012", "2025", "2024-02-29"]);

    expect(courseCodesIn("BOM325_BOM370 Hydrogeologi")).toEqual(["BOM325", "BOM370"]);
    expect(courseCodesIn("LKt084- Industriell kemi, DAT 455")).toEqual(["LKT084", "DAT455"]);
    expect(courseCodesIn("Exam 2020-10-27")).toEqual([]);

    expect(countIn("150928-page1.pdf")).toBe(1);
    expect(countIn("150928-page1.pdf", "Föreläsningsanteckningar", "2015")).toBe(0);
    expect(countIn("Tenta 150928.pdf", "Föreläsningsanteckningar")).toBe(1);
    expect(countIn("150928.pdf", "Övningar", "Gamla tentor")).toBe(1);

    expect(datesInFolder("090112_tes.pdf", "090527_tes.pdf")[0]).toEqual(["2009-01-12", undefined]);
    expect(datesInFolder("tenta 090112.pdf", "tenta 270509.pdf")[0]).toEqual(["2009-01-12", "2012-01-09"]);
    expect(datesInFolder("090112_tes.pdf")).toEqual([["2009-01-12", "2012-01-09"]]);
  });
});

describe("pairFiles", () => {
  it("pairs exams with solutions, shares variantless solutions, and separates courses/days", () => {
    expect(pair(file("exam", paper), file("exam", solution), file("solution", solution))).toEqual([["exam", "solution"]]);
    expect(pair(file("tes", paper), file("losning", solution))).toEqual([["tes", "losning"]]);
    expect(pair(file("both", both))).toEqual([["both", "both"]]);
    expect(pair(file("both", both), file("tes", paper))).toEqual([["tes", "both"]]);
    expect(pair(file("losning", solution))).toEqual([[null, "losning"]]);

    const campuses = [
      { ...file("johanneberg", paper), variant: "Johanneberg" },
      { ...file("lindholmen", paper), variant: "Lindholmen" },
      file("solution", solution),
    ];
    expect(pair(...campuses)).toEqual([
      ["johanneberg", "solution"],
      ["lindholmen", "solution"],
    ]);

    const distinct = [file("a", paper), { ...file("b", solution), code: "ABC124" }, { ...file("c", solution), date: "2023-06-01" }];
    expect(pair(...distinct)).toEqual([
      ["a", null],
      [null, "b"],
      [null, "c"],
    ]);
  });

  it("separates variants by time/subject/letter/number and matches unnumbered solutions", () => {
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

    const unnumbered = ["Tentamen 1 2023-03-14.pdf", "Lösning 2023-03-14.pdf"];
    expect(pair(...unnumbered.map(read))).toEqual([unnumbered]);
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

    const numbered = ["TMA976_2020_Tenta3.pdf", "LösningsförslagTMA976_2020-2021_Tenta3.pdf"];
    expect(pair(...numbered.map(read))).toEqual([numbered]);
    const vt = ["tenta1-VT21.pdf", "tenta1-VT21-sol.pdf", "sol-tenta2-VT21.pdf"].map((name) => ({
      ...readFileName([name.replace("VT21", "2021")])!,
      code: "TMA373",
      url: name,
    }));
    expect(pair(...vt)).toEqual([
      ["tenta1-VT21.pdf", "tenta1-VT21-sol.pdf"],
      [null, "sol-tenta2-VT21.pdf"],
    ]);
  });
});
