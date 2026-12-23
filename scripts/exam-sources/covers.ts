/**
 * What the first pages of some papers say that the sites with them do not. The student archives chalmerstenta.se and
 * indomet.github.io have the same papers, each listed under one course and day.
 */
import type { SourcedPaper } from "../../src/domain/exam-papers.ts";

type Paper = Omit<SourcedPaper, "source">;

/** The days whose files in the archives are the minutes of a course board meeting, or another course's exam. */
const MISFILED: Readonly<Record<string, string>> = {
  BOM225: "2022-01-10",
  BOM370: "2022-01-15",
  DAT038: "2021-04-07",
  DAT043: "2020-08-19",
  DAT055: "2022-03-17",
  ESS101: "2020-01-09",
  KFK163: "2022-01-03",
};

/** The course on the exam itself, by the course and the day that the archives have. */
const COURSES_ON_COVERS: Readonly<Record<string, string>> = { "IMS145 2020-10-30": "SEE095" };

/**
 * Exams that a site lists under a course or a day that they are not of, by the end of their address, after the course
 * when another course has the same link rightly. The right course and day have them too.
 */
const IN_WRONG_FOLDER = [
  "/courses/19854/files/2257804",
  "MVE610 https://canvas.chalmers.se/courses/33150/files/3812391",
  "/d/1FL-CWDZLoKXdasnPG9vhRCKKMfJfIjUm/view",
  "/d/1HuGUKXTlq3gqyzf2d2Ftk32lPnfz4Hm6/view",
  "/d/13-QP6VIvYGaXhDbO7HSFhztkikaTfqbq/view",
];

/** The day on the exam itself, by the end of its address. The site has another day, or the results have the day they came. */
const DAYS_ON_COVERS: Readonly<Record<string, string>> = {
  "/IMS145/20260601-tenta.pdf": "2026-01-07",
  "/dat516/Tentor/apyth_2025-08-01_TL.pdf": "2025-08-22",
  "/mve162/Tentor/odematmod_2026-06-0_TL.pdf": "2026-06-01",
  "/courses/38982/files/4807688": "2026-06-01",
  "/courses/36868/files/4874395": "2026-08-20",
  "/courses/22309/files/2849549": "2023-08-21",
  "/courses/36868/files/4523743": "2026-01-16",
  "/courses/36868/files/4858566": "2026-04-09",
  "/courses/7576/files/335338": "2020-01-08",
  "/d/1Vh_E1_Tz0EXSDje-XlocuX8fFo1s4P1P/view": "2020-08-25",
  "/d/1TyOBHNYitOBNyCaoMKzo0bgMhkjLho35/view": "2024-04-05",
  "/d/1vJu59ByjEwWiAVCSa8z2FqV07NRhsR1g/view": "2022-10-08",
  "/d/1X6T2uQILSrWRAU0aetb5U5bkEmB0szT3/view": "2022-08-16",
  "/d/12AwuHiwPBPE3JG0-OLkdjpb53uoYb_v8/view": "2018-06-02",
  "/DAT151/20140114-tenta.pdf": "2014-01-15",
  "/EDA093/20211024-inkluderat.pdf": "2021-10-23",
  "/edu/year/2013/course/EDA263/exams/exam_compsec130307.pdf": "2013-03-12",
  "/ere091/Tentor/regler_2017-08-26_TL.pdf": "2017-08-25",
  "/ERE103/20170409-inkluderat.pdf": "2017-04-10",
  "/FFR105/20151025-tenta.pdf": "2015-10-28",
  "/d/1ei0hoKSaHzr3FsDY7A09iupqS4sidlJ6/view": "2017-12-21",
  "/d/18W55Bv5HGu1NX9hr0j0scRzZi_B2oLTp/view": "2026-03-17",
  "/Math/Grundutb/CTH/lma033a/1314/lma_033a_20140416.pdf": "2014-04-23",
  "/Stat/Grundutb/CTH/lma522/1819/tentor/LMA201_201708.pdf": "2017-08-25",
  "/mha021/Tentor/fem_2021_08_21_T.pdf": "2021-08-25",
  "/courses/7422/files/336210": "2020-01-09",
  "/mve025/Tentor/komplex_2015-10-27_TL.pdf": "2015-10-29",
  "/mve030/Tentor/fourier_2013-01-14_TL.pdf": "2013-01-15",
  "/MVE041/20181012-tenta.pdf": "2018-10-13",
  "/Math/Grundutb/CTH/mve045/1819/MVE045_Tenta_2_Januari_2019_med_facit.pdf": "2019-01-07",
  "/Stat/Grundutb/CTH/mve055/1617/tenta_140113_eng.pdf": "2014-01-15",
  "/mve150/Tentor/Algebra_2019-03-23_TL.pdf": "2019-03-22",
  "/Stat/Grundutb/CTH/mve220/1819/tentaMVE220-180823.pdf": "2018-08-24",
  "/courses/40827/files/4970252": "2026-08-19",
  "/Math/Grundutb/CTH/mve335/1516/m1601.pdf": "2016-01-07",
  "/Math/Grundutb/CTH/mve335/1516/MVE335oktobertenta.pdf": "2015-10-28",
  "/mve347/Tentor/momm_2025-06-01_T.pdf": "2025-06-03",
  "/d/1CBUlFO5tZum8wuIopqG7FwubaLWJCwTr/view": "2019-04-26",
  "/courses/35818/files/4873621": "2026-08-18",
  "/Math/Grundutb/CTH/mve520/1819/Tenta/omtenta_2019_06_13_losn.pdf": "2019-06-12",
  "/mve550/Tentor/stock_2025-08-26_TL.pdf": "2025-08-25",
  "/mve550/Tentor/stock_2021-01-10_TL.pdf": "2021-01-09",
  "/mve695/Tentor/pde_2026-04-15_TL.pdf": "2026-04-09",
  "/PPU080/20231028-inkluderat.pdf": "2023-10-26",
  "/PPU080/20211029-inkluderat.pdf": "2021-10-28",
  "/PPU161/20251031-inkluderat.pdf": "2025-10-30",
  "/PPU210/20190424-inkluderat.pdf": "2019-04-25",
  "/edu/year/2016/course/TDA184/old-exams/2017-04.pdf": "2017-04-11",
  "/edu/year/2011/course/TDA452/2011-12.pdf": "2011-12-13",
  "/tif385/Tentor/bayesmask_2024-04-05_TL.pdf": "2024-04-03",
  "/tif385/Tentor/bayesmask_2024-01-09_TL.pdf": "2024-01-12",
  "/d/1TCv4LRrSK1OAHyid-1SNGTtBFrs0cWYM/view": "2016-08-26",
  "/tma321/Tentor/matstat_2019-06-06_TL.pdf": "2019-06-03",
  "/Stat/Grundutb/CTH/tma321/1516/Tentamen_F_KF_20130522.pdf": "2013-05-27",
  "/d/1H4M8B7KZ5T12aQy7TJfznQi9bXkz8iNg/view": "2024-01-13",
  "/tma970/Tentor/analys-inl_2026-01-06_TL.pdf": "2026-01-08",
  "/tma970/Tentor/analys-inl_2025-10-27_TL.pdf": "2025-10-29",
  "/tma970/Tentor/analys-inl_2021-08-21_TL.pdf": "2021-08-27",
  "/tme010/Tentor/mek-tm_2026-04-05_TL.pdf": "2026-04-10",
  "/edu/year/2019/course/TMV027/old-exams/2019-03.pdf": "2019-03-21",
  "/Math/Grundutb/CTH/tmv036c/1314/tmv036c_120830.pdf": "2012-09-01",
  "/Math/Grundutb/CTH/tmv142/1516/1604t.pdf": "2016-04-07",
  "/TMV170/20200320-tenta.pdf": "2020-03-19",
  "/TMV210/20161216-inkluderat.pdf": "2016-12-21",
  "/Math/Grundutb/CTH/tmv225/1112/tentor/111021.pdf": "2011-10-22",
  "/dat151/2014-01-14-exam.pdf": "2014-01-15",
  "/dit401/2021-10-24-exam-with-solutions.pdf": "2021-10-23",
  "/ere103/2017-04-09-exam-with-solutions.pdf": "2017-04-10",
  "/ffr105/2015-10-25-exam.pdf": "2015-10-28",
  "/mve041/2018-10-12-exam.pdf": "2018-10-13",
  "/MVE055/20140113-tenta.pdf": "2014-01-15",
  "/mve055/2014-01-13-exam.pdf": "2014-01-15",
  "/ppu080/2021-10-29-exam-with-solutions.pdf": "2021-10-28",
  "/ppu080/2023-10-28-exam-with-solutions.pdf": "2023-10-26",
  "/ppu161/2025-10-31-exam-with-solutions.pdf": "2025-10-30",
  "/ppu210/2019-04-24-exam-with-solutions.pdf": "2019-04-25",
  "/tmv036c/1112/tmv036c_120830.pdf": "2012-09-01",
  "/tmv170/2020-03-20-exam.pdf": "2020-03-19",
  "/tmv210/2016-12-16-exam-with-solutions.pdf": "2016-12-21",
};

const addressOf = ({ paper, solution }: Paper) => paper ?? solution ?? "";

/** `papers` of an archive without the misfiled ones, or under the course that they are of. */
export const underTheirCourse = (papers: readonly Paper[]): Paper[] =>
  papers
    .filter(({ code, date }) => MISFILED[code] !== date)
    .map((paper) => ({ ...paper, code: COURSES_ON_COVERS[`${paper.code} ${paper.date}`] ?? paper.code }));

export const isInItsFolder = (paper: Paper) => !IN_WRONG_FOLDER.some((end) => `${paper.code} ${addressOf(paper)}`.endsWith(end));

/** `paper` on the day that its first page says. */
export function onDayOfCover(paper: SourcedPaper): SourcedPaper {
  const address = addressOf(paper);
  const [, date] = Object.entries(DAYS_ON_COVERS).find(([end]) => address.endsWith(end)) ?? [];
  if (!date) return paper;
  const { sitting: _, otherDate: __, variant, ...rest } = paper;
  return { ...rest, date, ...(!paper.sitting && variant && { variant }) };
}
