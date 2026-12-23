import { afterEach, describe, expect, it, vi } from "vitest";
import { isOpen } from "./fetch-text.ts";

/** Answers every request as a server does that ends at `url`, where a redirect can lead. */
const answer = (url: string, status = 200, type = "application/pdf") => {
  const response = Object.defineProperty(new Response(null, { status, headers: { "content-type": type } }), "url", { value: url });
  vi.stubGlobal("fetch", () => Promise.resolve(response));
};
afterEach(() => vi.unstubAllGlobals());

const FILE = "https://canvas.chalmers.se/courses/22398/files/2591629";

describe("isOpen", () => {
  it.each([
    ["an open file", FILE, FILE, 200, true],
    ["a file that Canvas asks visitors to sign in for", FILE, "https://dub.login.instructure.com/discovery/28d3?target=x", 200, false],
    ["a login page on Canvas itself", FILE, "https://canvas.chalmers.se/login/saml", 200, false],
    ["a removed file", FILE, FILE, 404, false],
    ["a server that is down", FILE, FILE, 500, true],
  ])("says whether %s opens", async (_, url, final, status, expected) => {
    answer(final, status);
    expect(await isOpen(url)).toBe(expected);
  });

  it("takes a web page for a Dropbox download as a removed file", async () => {
    const url = "https://www.dropbox.com/s/abc123/tenta.pdf?dl=0";
    answer(url, 200, "text/html");
    expect(await isOpen(url)).toBe(false);
  });
});
