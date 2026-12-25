import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { grades } from "../src/domain/test-fixtures.ts";
import { toCourseHead, toParts, toProgrammes, upstreamCourseSchema, upstreamResultsSchema } from "./fetch-results.ts";

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8"));
const courses = z.object({ courses: z.array(upstreamCourseSchema) }).parse(fixture("stats-courses.json")).courses;

describe("fetch-results transforms", () => {
  it("maps course heads (treating '-' as null) and sentence-cases programme names", () => {
    expect(courses.map(toCourseHead)).toEqual([
      { code: "CIUX03", name: "Kandidatarbete vid Tillämpad informationsteknologi", programme: "TKITE" },
      { code: "CIU250", name: "Interkulturell kommunikativ kompetens", programme: "SPRAK" },
      { code: "ACE615", name: "Form, rum och struktur", programme: null },
      { code: "CTE031", name: "Teknikhistoria", programme: "MTS" },
    ]);
    expect(toProgrammes(courses)).toEqual({ MTS: "MTS", SPRAK: "SPRAK", TKITE: "Informationsteknik, civilingenjör" });
    expect(
      toProgrammes([
        { courseCode: "A", courseName: "A", programShort: "XA", programLong: "  ARKITEKTUR " },
        { courseCode: "B", courseName: "B", programShort: "XB" },
      ]),
    ).toEqual({ XA: "Arkitektur", XB: "XB" });
  });

  it("groups TDA357 results into exam and lab parts, summing repeated sittings oldest first", () => {
    const results = upstreamResultsSchema.parse(fixture("stats-results.json"));
    expect(toParts(results)).toEqual([
      {
        type: "Tentamen",
        code: "0106",
        sittings: [
          { date: "2025-01-15", grades: grades({ U: 62, "3": 40, "4": 32, "5": 18 }) },
          { date: "2025-03-21", grades: grades({ U: 60, "3": 51, "4": 26, "5": 18 }) },
          { date: "2025-08-28", grades: grades({ U: 36, "3": 12, "4": 1, "5": 2 }) },
        ],
      },
      {
        type: "Laboration",
        code: "0206",
        sittings: [
          { date: "2021-09-06", grades: grades({ G: 2 }) },
          { date: "2025-03-16", grades: grades({ U: 6, G: 107 }) },
          { date: "2025-03-17", grades: grades({ U: 1 }) },
        ],
      },
    ]);
  });
});
