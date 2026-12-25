import { describe, expect, it } from "vitest";
import { paragraphsOf } from "./plain-text.ts";

describe("paragraphsOf", () => {
  it.each([
    [
      "Mathematics (at least 30 cr.), Programming\r\nPreferable course experience: Matlab\r\n\r\n",
      ["Mathematics (at least 30 cr.), Programming", "Preferable course experience: Matlab"],
    ],
    [
      '<div style=""><font face="Arial"><span>Mathematics,&nbsp; Programming&nbsp;</span></font></div><div>Fields &amp; Waves<br>Matlab</div><div><br></div>',
      ["Mathematics, Programming", "Fields & Waves", "Matlab"],
    ],
    ["Bachelor\u0092s degree, Stress \u0096 Strain", ["Bachelor’s degree, Stress – Strain"]],
    ["", []],
  ])("extracts paragraphs from %j", (input, expected) => {
    expect(paragraphsOf(input)).toEqual(expected);
  });
});
