import { describe, expect, it } from "vitest";
import { admissionTo, eligibilityOf, type CourseRule, type GuideMaster } from "./eligibility.ts";
import { roundKey, studyYears, type StudyPeriod } from "./programme-plans.ts";
import { planCourse, planOf } from "./test-fixtures.ts";

const course = (code: string, registration = false): CourseRule => ({ kind: "course", codes: [code], name: `${code} name`, registration });
const offered = (code: string, year: number, ...periods: StudyPeriod[]) => ({ code, name: `${code} name`, year, periods });
const multivariable: CourseRule = { kind: "any", of: [course("LMA017"), course("MVE655")] };
const ai: CourseRule = { kind: "all", of: [multivariable, course("DAT566")] };

describe("eligibilityOf", () => {
  it("checks deadlines (LP1-LP3 completed, LP4 only with registration), alternate codes, and nested atLeast rules", () => {
    const check = (rule: CourseRule, taken: ReturnType<typeof offered>[]) => {
      const res = eligibilityOf({ kind: "courses", rule }, { taken, offered: [] });
      return res.kind === "courses" && res.met;
    };
    // Year 2 Summer & Year 3 LP3 count; Year 3 LP4, LP3-LP4, and Year 4 LP1 are too late.
    expect(check(course("SUM"), [offered("SUM", 2, "Summer")])).toBe(true);
    expect(check(course("LP3"), [offered("LP3", 3, "LP3")])).toBe(true);
    expect(check(course("LP4"), [offered("LP4", 3, "LP4")])).toBe(false);
    expect(check(course("LP34"), [offered("LP34", 3, "LP3", "LP4")])).toBe(false);
    expect(check(course("Y4"), [offered("Y4", 4, "LP1")])).toBe(false);
    expect(check(course("DAT257", true), [offered("DAT257", 3, "LP4")])).toBe(true);

    const multiCode: CourseRule = { kind: "course", codes: ["DAT038", "TDA417"], name: "DSA", registration: false };
    expect(check(multiCode, [offered("TDA417", 2, "LP2")])).toBe(true);

    // Two courses inside the same `any` item count only once towards `atLeast`.
    const hydrology: CourseRule = { kind: "any", of: [course("BOM350"), course("ACE185")] };
    const atLeast: CourseRule = { kind: "atLeast", count: 2, of: [course("BOM345"), hydrology, course("BOM360"), course("BOM370")] };
    expect(check(atLeast, [offered("BOM350", 2, "LP1"), offered("ACE185", 2, "LP2")])).toBe(false);
    expect(check(atLeast, [offered("BOM350", 2, "LP1"), offered("BOM360", 3, "LP1")])).toBe(true);
    expect(eligibilityOf({ kind: "regulations" }, { taken: [], offered: [] })).toEqual({ kind: "regulations" });
  });

  it("reports held, late, offered, and narrowed rules per clause", () => {
    const taken = [offered("LMA017", 2, "LP3"), offered("DAT566", 3, "LP4")];
    const options = [offered("LMA017", 2, "LP3"), offered("DAT566", 3, "LP2"), offered("DAT566", 3, "LP4"), offered("MVE655", 3, "LP1")];
    expect(eligibilityOf({ kind: "courses", rule: ai }, { taken, offered: options })).toEqual({
      kind: "courses",
      met: false,
      clauses: [
        {
          rule: multivariable,
          met: true,
          have: 1,
          need: 1,
          held: [offered("LMA017", 2, "LP3")],
          late: [],
          offered: [],
          offeredLate: [],
          reach: "plans",
          withinPlans: course("LMA017"),
        },
        {
          rule: course("DAT566"),
          met: false,
          have: 0,
          need: 1,
          held: [],
          late: [offered("DAT566", 3, "LP4")],
          offered: [offered("DAT566", 3, "LP2")],
          offeredLate: [offered("DAT566", 3, "LP4")],
          reach: "plans",
          withinPlans: course("DAT566"),
        },
      ],
    });
  });

  it("classifies reach (plans, late, outside) and narrows rules to choices offered in years 1-3", () => {
    const calculus: CourseRule = { kind: "any", of: [course("LMA017"), course("MVE270"), course("MVE255"), course("MVE655")] };
    const fluids: CourseRule = { kind: "atLeast", count: 2, of: [course("MTF053"), course("KBT340"), course("MMS260")] };
    const rule: CourseRule = { kind: "all", of: [calculus, course("EEM076"), course("PPU061"), fluids] };
    const options = [offered("MVE270", 2, "LP3"), offered("EEM076", 3, "LP4"), offered("KBT340", 2, "LP2"), offered("MMS260", 4, "LP1")];
    const res = eligibilityOf({ kind: "courses", rule }, { taken: [], offered: options });
    expect(res.kind === "courses" && res.clauses.map((c) => [c.reach, c.withinPlans])).toEqual([
      ["plans", course("MVE270")],
      ["late", course("EEM076")],
      ["outside", course("PPU061")],
      ["late", { kind: "all", of: [course("KBT340"), course("MMS260")] }],
    ]);
  });
});

describe("admissionTo", () => {
  const masters: GuideMaster[] = [
    {
      code: "MPEIE",
      specialisation: null,
      recommended: [],
      entries: [
        { programme: "TKMSK", path: "threeYear", admission: { kind: "courses", rule: course("SSY061") }, recommended: [], corrections: [] },
        { programme: "TKMSK", path: "fiveYear", admission: { kind: "compulsory" }, recommended: [], corrections: [] },
      ],
    },
    {
      code: "MPEIE",
      specialisation: "Fluid Mechanics and Water Systems",
      recommended: [],
      entries: [
        {
          programme: "TKMSK",
          path: null,
          admission: { kind: "courses", rule: { kind: "all", of: [course("TMV216"), course("TME010"), course("TEK125")] } },
          recommended: [],
          corrections: [{ guide: "MTF035 Strömningsmekanik", corrected: "MTF053 Strömningsmekanik" }],
        },
      ],
    },
  ];
  const guide = { academicYear: "2027/2028", masters };
  const tkmsk = planOf("TKMSK", {
    1: [planCourse("TMV216", { rule: "O" })],
    3: [
      planCourse("TME010", { rule: "O", track: "Industrial production" }),
      planCourse("MVE137", { rule: "O", track: "Financial mathematics" }),
      planCourse("TEK125", { periods: ["LP2"] }),
    ],
  });
  const years = studyYears(tkmsk, planOf("MPPRO", { 1: [planCourse("PPU190", { rule: "O" })] }));
  const input = {
    programme: "TKMSK",
    masterStart: 2027,
    years,
    picks: [{ number: 3, programme: "TKMSK", year: 3, key: roundKey("TEK125", ["LP2"]) }],
    track: "Industrial production",
  };

  it("checks guide fit, five-year path, case-insensitive specialisations, corrections, and years 1-3 track/picks", () => {
    expect(admissionTo(guide, "MPEIE", undefined, { ...input, masterStart: 2026 })).toBeUndefined();
    expect(admissionTo(guide, "MPEIE", undefined, input)).toMatchObject({ fit: "own", admission: { kind: "compulsory" }, corrections: [] });
    expect(admissionTo(guide, "MPEIE", undefined, { ...input, masterStart: 2028 })?.fit).toBe("earlier");
    expect(admissionTo(guide, "MPEIE", "Fluid mechanics and water systems", input)).toMatchObject({
      specialisation: "Fluid Mechanics and Water Systems",
      corrections: [{ guide: "MTF035 Strömningsmekanik", corrected: "MTF053 Strömningsmekanik" }],
      eligibility: { kind: "courses", met: true },
    });
    // Without the Industrial production track, TME010 is not taken; year 4's PPU190 is not offered in years 1-3.
    const noTrack = admissionTo(guide, "MPEIE", "Fluid Mechanics and Water Systems", { ...input, track: undefined });
    expect(noTrack?.eligibility).toMatchObject({ kind: "courses", met: false });
    expect(admissionTo(guide, "MPEIE", undefined, { ...input, programme: "TKDAT" })?.admission).toEqual({ kind: "regulations" });
    expect(admissionTo(guide, "MPALG", undefined, input)).toBeUndefined();
  });
});
