import { describe, expect, it } from "vitest";
import { followUrl, type SearchText } from "./use-search-text";

const field: SearchText = { text: "tda", seen: "", sent: ["t"] };

describe("followUrl", () => {
  it("keeps what is typed while the URL catches up with what the field sent", () => {
    expect(followUrl(field, "t")).toEqual({ text: "tda", seen: "t", sent: [] });
  });

  it("forgets the texts that the URL skipped", () => {
    expect(followUrl({ text: "tda357", seen: "", sent: ["t", "tda"] }, "tda")).toEqual({ text: "tda357", seen: "tda", sent: [] });
  });

  it("takes the URL's search when something else changed it", () => {
    expect(followUrl({ text: "tda", seen: "tda", sent: [] }, "")).toEqual({ text: "", seen: "", sent: [] });
    expect(followUrl(field, "mve")).toEqual({ text: "mve", seen: "mve", sent: [] });
  });
});
