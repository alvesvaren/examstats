import { describe, expect, it } from "vitest";
import { datedPlan, planCourse } from "./test-fixtures.ts";
import { upcomingMasters, type UpcomingMastersFile } from "./upcoming-masters.ts";

const course = (code: string, name: string, overrides = {}) =>
  planCourse(code, { name, block: "A", examiners: ["Ada Lovelace"], modules: [{ code: "0101", credits: 7.5 }], seats: 80, ...overrides });

const current = [
  datedPlan("2026/2027", "MPALG", {
    1: [
      course("DAT400", "Algorithms, advanced course"),
      course("DAT400", "Algorithms, advanced course", { periods: ["LP3"] }),
      course("TMA947", "Nonlinear optimization", { periods: ["LP2"] }),
      course("TIF106", "Non-equilibrium processes", { periods: ["LP4"] }),
      course("EDA223", "Real time systems", { periods: ["LP3"] }),
    ],
  }),
  datedPlan("2026/2027", "TKDAT", { 1: [course("TDA101", "Complexity"), course("DAT222", "Complexity")] }),
  datedPlan("2026/2027", "MPCSC", { 1: [course("DAT222", "Complexity")] }),
  datedPlan("2026/2027", "MPBIO", { 1: [course("KBT100", "Biotechnology")] }),
];

const listed = (name: string, overrides: Partial<NonNullable<UpcomingMastersFile["masters"][number]["courses"]>[number]> = {}) => ({
  name,
  requirement: "elective" as const,
  track: null,
  year: 1,
  preliminary: false,
  ...overrides,
});

const file: UpcomingMastersFile = {
  academicYear: "2027/2028",
  matrix: "https://example.com/matrix.xlsx",
  matrixUpdated: "2026-10-08",
  masters: [
    {
      code: "MPCOS",
      name: "Computer Science",
      courseList: "https://example.com/mpcos.pdf",
      accreditations: [
        { programme: "TKDAT", degree: "engineering", specialisations: [] },
        { programme: "TKELT", degree: "engineering", specialisations: ["Algorithms"] },
      ],
      courses: [
        listed("Algorithms advanced course", { requirement: "compulsory" }),
        listed("Nonlinear optimisation", { requirement: "compulsoryElective", track: "Algorithms" }),
        listed("Complexity", { year: 2 }),
        listed("Mathematics for AI", { preliminary: true }),
        listed("Master’s thesis", { requirement: "compulsory", year: 2 }),
        listed("Nonequilibrium processes", { year: 2 }),
        listed("Real-Time Systems", { year: 2, preliminary: true }),
      ],
    },
    {
      code: "MPBIO",
      name: "Biotechnology",
      courseList: null,
      accreditations: [{ programme: "TKDAT", degree: "engineering", specialisations: [] }],
      courses: null,
    },
  ],
};

const accrediting = (specialisations: string[]): UpcomingMastersFile => ({
  ...file,
  masters: [
    {
      ...file.masters[0]!,
      accreditations: [{ programme: "TKAUT", degree: "engineering", specialisations }],
      courses: [
        listed("Nonlinear optimisation", { track: "Algorithms" }),
        listed("Complexity", { track: "Sustainability modelling and analytics", year: 2 }),
      ],
    },
  ],
});

describe("upcomingMasters", () => {
  const { plans, info } = upcomingMasters(file, current, [{ code: "TMA947", en: "Nonlinear optimisation", sv: "Ickelinjär optimering" }]);
  const mpcos = plans.find((p) => p.code === "MPCOS")!;
  const yearOf = (year: number) => mpcos.years.find((y) => y.year === year)!.courses;

  it("matches listed courses across spellings/hyphens into current rounds, preferring master's courses, and marks compulsory electives", () => {
    expect(yearOf(1).flatMap((c) => (c.pending ? [] : [[c.code, c.periods, c.rule, c.track]]))).toEqual([
      ["DAT400", ["LP1"], "O", null],
      ["DAT400", ["LP3"], "O", null],
      ["TMA947", ["LP2"], "V", "Algorithms"],
    ]);
    expect(yearOf(1)[0]).toMatchObject({ block: "A", examiners: ["Ada Lovelace"], seats: 80, credits: 7.5 });
    expect(yearOf(2).flatMap((c) => (c.pending ? [] : [[c.code, c.periods, c.preliminary]]))).toEqual([
      ["DAT222", ["LP1"], undefined],
      ["TIF106", ["LP4"], undefined],
      ["EDA223", ["LP3"], true],
    ]);
    expect(mpcos.choices).toEqual([expect.objectContaining({ kind: "pick", minCourses: null, minCredits: null })]);
    expect(yearOf(1).find((c) => c.code === "TMA947")!.choices).toEqual([mpcos.choices[0]!.id]);
  });

  it("keeps unknown courses pending and gives theses the thesis rule", () => {
    expect(yearOf(1).filter((c) => c.pending)).toEqual([
      planCourse("new-mathematics-for-ai", {
        name: "Mathematics for AI",
        credits: 0,
        periods: [],
        periodCredits: [],
        pending: true,
        preliminary: true,
      }),
    ]);
    expect(yearOf(2).find((c) => c.name === "Master’s thesis")).toMatchObject({ code: "new-masters-thesis", rule: "X", pending: true });
  });

  it("keeps current plan when courses is null, and outputs course lists and accreditations", () => {
    const mpbio = plans.find((p) => p.code === "MPBIO");
    expect(mpbio).toEqual(expect.objectContaining({ code: "MPBIO", years: current[3]!.years }));
    expect(mpbio).not.toHaveProperty("academicYear");
    expect(info.masters).toEqual({ MPCOS: { courseList: "https://example.com/mpcos.pdf" }, MPBIO: { courseList: null } });
    expect(info.accreditations).toEqual({
      TKDAT: [
        { code: "MPCOS", specialisations: [] },
        { code: "MPBIO", specialisations: [] },
      ],
      TKELT: [{ code: "MPCOS", specialisations: ["Algorithms"] }],
    });
  });

  it("resolves matrix specialisation spellings to plan track names and throws on unknown specialisations", () => {
    expect(
      upcomingMasters(accrediting(["Sustainability Modeling and Analytics", "Space Algorithms"]), current, []).info.accreditations,
    ).toEqual({
      TKAUT: [{ code: "MPCOS", specialisations: ["Sustainability modelling and analytics", "Algorithms"] }],
    });
    expect(() => upcomingMasters(accrediting(["Robotics"]), current, [])).toThrow('MPCOS plans no specialisation "Robotics"');
  });
});
