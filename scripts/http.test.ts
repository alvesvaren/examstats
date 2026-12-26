import { afterEach, describe, expect, it, vi } from "vitest";
import { accessTo, openText, retry } from "./http.ts";

/** Answers every request as a server does that ends at `url`, where a redirect can lead. */
const answer = (url: string, status = 200, type = "application/pdf") => {
  const response = Object.defineProperty(new Response(null, { status, headers: { "content-type": type } }), "url", { value: url });
  vi.stubGlobal("fetch", () => Promise.resolve(response));
};
vi.mock("node:timers/promises", () => ({ setTimeout: () => Promise.resolve() }));
afterEach(() => vi.unstubAllGlobals());

const FILE = "https://canvas.chalmers.se/courses/22398/files/2591629";

describe("accessTo", () => {
  it.each([
    ["an open file", FILE, FILE, 200, "open"],
    ["a file that Canvas asks visitors to sign in for", FILE, "https://dub.login.instructure.com/discovery/28d3?target=x", 200, "login"],
    ["a login page on Canvas itself", FILE, "https://canvas.chalmers.se/login/saml", 200, "login"],
    ["a removed file", FILE, FILE, 404, "gone"],
    ["a server that is down", FILE, FILE, 500, "open"],
  ])("says who can open %s", async (_, url, final, status, expected) => {
    answer(final, status);
    expect(await accessTo(url)).toBe(expected);
  });

  it("asks again when the connection is lost, so a removed file does not pass as open", async () => {
    const lostOnce = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("lost"))
      .mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", lostOnce);
    expect(await accessTo(FILE)).toBe("gone");
  });

  it("takes a web page for a Dropbox download as a removed file", async () => {
    const url = "https://www.dropbox.com/s/abc123/tenta.pdf?dl=0";
    answer(url, 200, "text/html");
    expect(await accessTo(url)).toBe("gone");
  });
});

describe("retry", () => {
  it("retries transient failures and stops early when shouldRetry returns false", async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("boom")).mockResolvedValue("ok");
    expect(await retry(fn)).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);

    const stop = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("final"));
    await expect(retry(stop, { shouldRetry: () => false })).rejects.toThrow("final");
    expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe("openText", () => {
  it("returns null on final statuses and rethrows transient failures", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 404 })));
    expect(await openText(FILE)).toBeNull();

    vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 500 })));
    await expect(openText(FILE)).rejects.toThrow("500");
  });
});
