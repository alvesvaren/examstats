import { describe, expect, it } from "vitest";
import { inLanguage, nameOf, otherNameOf } from "./names.ts";

describe("names", () => {
  it("resolves bilingual names, switches language, and returns otherName only when it differs", () => {
    expect(nameOf({ en: "Databases", sv: "Databaser" }, "Databaser")).toEqual({ name: "Databases", swedishName: "Databaser" });
    expect(nameOf(undefined, "Linjär algebra")).toEqual({ name: "Linjär algebra", swedishName: "Linjär algebra" });
    const databases = { code: "TDA357", name: "Databases", swedishName: "Databaser" };
    expect(inLanguage(databases, "sv")).toEqual({ ...databases, name: "Databaser", otherName: "Databases" });
    expect(inLanguage(databases, "en")).toEqual({ ...databases, otherName: "Databaser" });
    const names = {
      TKDAT: { name: "Computer Science and Engineering", otherName: "Datateknik" },
      MPSOF: { name: "Software Engineering and Technology", otherName: "Software engineering and technology" },
    };
    expect(["TKDAT", "MPSOF", "MBATT"].map((code) => otherNameOf(names, code))).toEqual(["Datateknik", undefined, undefined]);
  });
});
