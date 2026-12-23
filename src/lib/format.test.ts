import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("writes a date as the same day in every time zone", async () => {
  // The formats take the time zone when the module loads.
  vi.stubEnv("TZ", "America/New_York");
  vi.resetModules();
  const { FORMATS } = await import("./format.ts");
  expect(FORMATS.en.day("2026-03-20")).toBe("20 Mar 2026");
  expect(FORMATS.en.month("2026-03-01")).toBe("Mar 2026");
  expect(FORMATS.en.partialDate("2026-03")).toBe("Mar 2026");
});
