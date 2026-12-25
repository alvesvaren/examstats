import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { documentLinks, guideLines, guideYear, parseGuide, requirementOf } from "./eligibility.ts";

/** The guide for 2027/2028 as `pdfPages` reads it, one page per form feed. */
const pages = readFileSync(new URL("fixtures/chalmers-eligibility-guide.txt", import.meta.url), "utf8").split("\f");
const { masters, problems } = parseGuide(pages);

const course = (codes: string[], name: string, registration = false) => ({ kind: "course", codes, name, registration });
const section = (master: string, specialisation: string | null = null) =>
  masters.find((m) => m.code === master && m.specialisation === specialisation)!;
const entry = (master: string, programme: string, specialisation: string | null = null) =>
  section(master, specialisation).entries.filter((e) => e.programme === programme);

describe("guide helpers", () => {
  const fullYearTitle =
    "Valav masterprogramför Chalmersstudenter\nBehörighetsguide:\nkurskrav,ackrediteringar,villkoradeackrediteringaroch förtur\n" +
    "Dokumentetkompletterarfastställd\nAntagningsordningför grundutbildning,förutbildningsamt fort- och\n" +
    "vidareutbildningvid Chalmerstekniskahögskolaför läsåret2027/2028\nversion2\nMed rättningar av version1";

  it.each([
    ["fixture title page", pages, "2027/2028"],
    ["full second year (version 2)", [fullYearTitle], "2027/2028"],
    [
      "admission regulations (not a guide)",
      ["Beslut av: Typ av styrdokument: Diarienummer\nVicerektor för utbildning Regler C 2026-0643"],
      null,
    ],
  ])("guideYear reads %s", (_, input, expected) => {
    expect(guideYear(input)).toBe(expected);
  });

  it("documentLinks deduplicates archived PDF links and guideLines strips page numbers", () => {
    const link = "https://webbpublicering360.portal.chalmers.se/Extern/Home/Download?recordnor=1123042%262026_10%261391991_1_1.PDF%26ex";
    const html = `<a href="/api/media/?url=${link}"><a href="/api/media/?url=${link}"><a href="/api/media/?url=https://cms.www.chalmers.se/Media/d0rjpp5z/matris.xlsx">`;
    expect(documentLinks(html, "https://www.chalmers.se/utbildning/antagningsordning/")).toEqual([
      `https://www.chalmers.se/api/media/?url=${link}`,
    ]);
    expect(guideLines(["7\nMVE655  Flervariabelanalys\nsamt", "DAT566 Introduktion till data science och AI\n8"])).toEqual([
      "MVE655 Flervariabelanalys",
      "samt",
      "DAT566 Introduktion till data science och AI",
    ]);
  });
});

describe("requirementOf", () => {
  it("reads alternative lines and flexible course/samt spellings", () => {
    expect(
      requirementOf(["LMA017 Matematisk analys i flera variabler eller MVE655 Flervariabelanalys", "samt", "DAT566 Introduktion"]),
    ).toEqual({
      kind: "all",
      of: [
        { kind: "any", of: [course(["LMA017"], "Matematisk analys i flera variabler"), course(["MVE655"], "Flervariabelanalys")] },
        course(["DAT566"], "Introduktion"),
      ],
    });
    expect(requirementOf(["MTF053 - Strömningsmekanik", "Samt", "LMA224Matematisk överbryggningskurs"])).toEqual({
      kind: "all",
      of: [course(["MTF053"], "Strömningsmekanik"), course(["LMA224"], "Matematisk överbryggningskurs")],
    });
  });

  it.each([
    ["two courses without combiner", ["TME305/TME187 Strukturmekanik", "MVE500 Serier och derivator i flera variabler"]],
    ["fewer courses than atLeast count", ["2 av 3 valfritt från nedan kurser", "BOM345 Vattenteknik och miljö", "BOM360 Infrastruktur"]],
    ["credits-only requirement", ["22.5 hp i matematik eller matematisk statistik (utöver grundprogrammets obligatoriska kurser)"]],
    ["trailing samt", ["MVE655 Flervariabelanalys", "samt"]],
  ])("returns null for %s", (_, lines) => {
    expect(requirementOf(lines)).toBeNull();
  });
});

describe("parseGuide", () => {
  it("reports only the known unparseable blocks and finds all 40 master/specialisation sections", () => {
    expect(problems).toEqual([
      "MPDEM TKARK: its line says what the parser does not know: Arkitektur, arkitekt (300hp) (TKARK) – förtur TKARK placeras i urvalsgrupp GP. Förtur ska tillämpas från och med HT27 och tillsvidare. Programmet ackrediterar inte MPDEM.",
      "MPEIE (Fluid Mechanics and Water Systems) TISAM: its course requirements do not follow the guide's grammar",
      ...["TIDAL", "TIDSL", "TIELL", "TIKEL", "TIMAL", "TIMEL", "TISAM"].map(
        (code) => `MPLOL ${code}: its course requirements do not follow the guide's grammar`,
      ),
      "MPMSD TKIEK: its heading is not one the parser knows",
      "MPSGE TKATK: it has no course requirements, nor a heading that says why",
      "MPSGE TISAM: its course requirements do not follow the guide's grammar",
    ]);
    expect(masters.filter((m) => m.specialisation).map((m) => `${m.code} ${m.specialisation}`)).toEqual([
      "MPEIE Fluid Mechanics and Water Systems",
      "MPHCD Game Design and Development",
      "MPHCD Integrated Product Design",
      "MPMBE Naval Architecture and Ocean Engineering",
      "MPSLC Communication and Sensing",
    ]);
    expect(masters).toHaveLength(40);
  });

  it("parses single-programme, shared-heading, dual-path, alternative, atLeast and registration rules", () => {
    expect(entry("MPAIN", "TKDAT")).toEqual([
      {
        programme: "TKDAT",
        path: null,
        admission: {
          kind: "courses",
          rule: {
            kind: "all",
            of: [
              { kind: "any", of: [course(["LMA017"], "Matematisk analys i flera variabler"), course(["MVE655"], "Flervariabelanalys")] },
              course(["DAT566"], "Introduktion till data science och AI"),
            ],
          },
        },
        recommended: [],
        corrections: [],
      },
    ]);

    const shared = {
      kind: "all",
      of: [course(["DAT566"], "Introduktion till data science och AI"), course(["DAT038", "TDA417"], "Datastrukturer och algoritmer")],
    };
    expect([...entry("MPAIN", "TKELT"), ...entry("MPAIN", "TKIEK")].map((e) => e.admission)).toEqual([
      { kind: "courses", rule: shared },
      { kind: "courses", rule: shared },
    ]);

    expect(entry("MPCME", "TKMSK").map(({ path, admission }) => ({ path, kind: admission.kind }))).toEqual([
      { path: "fiveYear", kind: "courses" },
      { path: "threeYear", kind: "courses" },
    ]);
    expect(entry("MPHCD", "TKMSK").map((e) => e.path)).toEqual([null]);

    expect(entry("MPCME", "TKKEF")[0]!.admission).toMatchObject({
      kind: "courses",
      rule: {
        kind: "any",
        of: [
          { kind: "all", of: { length: 2 } },
          { kind: "all", of: { length: 3 } },
        ],
      },
    });

    expect(entry("MPEIE", "TKSAM")[0]!.admission).toEqual({
      kind: "courses",
      rule: {
        kind: "atLeast",
        count: 2,
        of: [
          course(["BOM345"], "Vattenteknik och miljö"),
          { kind: "any", of: [course(["BOM350"], "Hydrologi och dagvatten"), course(["ACE185"], "Hydrologi och dagvatten")] },
          course(["BOM360"], "Infrastruktur"),
          course(["BOM370"], "Hydrogeologi och geoteknik"),
        ],
      },
    });

    expect(entry("MPHCD", "TKDAT")[0]!.admission).toEqual({
      kind: "courses",
      rule: {
        kind: "all",
        of: [course(["PPU061"], "Människa-maskinsystem"), course(["DAT257"], "Agile software project management", true)],
      },
    });
  });

  it("handles compulsory, regulations, verbatim words, deferred specialisations and recommended courses", () => {
    expect(entry("MPCOS", "TKDAT").map((e) => e.admission)).toEqual([{ kind: "compulsory" }]);
    expect(entry("MPMSD", "TKMAS").map((e) => e.admission)).toEqual([{ kind: "regulations" }]);
    expect(section("MPBDP").entries.every((e) => e.admission.kind === "regulations")).toBe(true);
    expect(entry("MPMSD", "TKIEK").map((e) => e.admission)).toEqual([
      {
        kind: "words",
        text:
          "Sökande från följande program uppfyller alla särskilda förkunskapskrav utifrån de obligatoriska kurserna i programmets kandidatdel samt kurserna inom teknikinriktningen Finansiell matematik (observera kravet på teknikinriktning)\n" +
          "Industriell ekonomi, civilingenjör (300hp) (TKIEK) - med villkorad ackreditering för specialiseringen: Financial mathematics",
      },
    ]);
    expect(section("MPSLC", "Communication and Sensing").entries).toEqual(section("MPSLC").entries);
    expect(section("MPCOS").recommended.map((c) => c.codes)).toEqual([["DAT026"], ["DAT710"]]);
    expect(entry("MPBEN", "TKSAM")[0]!.recommended.map((c) => c.codes)).toEqual([["BOM365"], ["BOM375"]]);
  });

  it("applies corrections only to matching programme lines and reports unused corrections", () => {
    const typo = {
      master: "MPEEE",
      specialisation: null,
      programme: "TKDAT",
      guide: "EEM031/EEF015 Elektromagnetisk fältteori",
      corrected: "EEF031/EEM015 Elektromagnetisk fältteori",
      reason: "The guide swapped the prefixes of the codes.",
    };
    const corrected = parseGuide(pages, [typo]);
    const mpeee = (programme: string) =>
      corrected.masters.find((m) => m.code === "MPEEE" && m.specialisation === null)!.entries.find((e) => e.programme === programme)!;
    const { admission, corrections } = mpeee("TKDAT");
    expect(admission.kind === "courses" && admission.rule.kind === "all" && admission.rule.of[0]).toEqual(
      course(["EEF031", "EEM015"], "Elektromagnetisk fältteori"),
    );
    expect(corrections).toEqual([{ guide: typo.guide, corrected: typo.corrected }]);
    expect(corrected.unused).toEqual([]);
    expect(mpeee("TKAUT").corrections).toEqual([]);
    expect(corrected.problems).toEqual(problems);

    const fixed = { ...typo, guide: "EEM031 Elektromagnetisk fältteori" };
    expect(parseGuide(pages, [fixed]).unused).toEqual([fixed]);
  });
});
