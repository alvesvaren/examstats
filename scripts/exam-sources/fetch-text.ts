import { setTimeout as sleep } from "node:timers/promises";

const RETRIES = 3;
const TIMEOUT_MS = 60_000;
/** How a site says that it gets too many requests. */
const BUSY_STATUSES = [429, 503];
/** Sites count requests per minute, so a busy one gets more than a minute to itself. */
const BUSY_WAIT_MS = 70_000;

class BusyError extends Error {}

/** The text at `url`. Tries again after a failure, waiting longer each time, and much longer when the site is busy. */
export async function fetchText(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.ok) return await response.text();
      const status = `${response.status} ${response.statusText}`;
      throw BUSY_STATUSES.includes(response.status) ? new BusyError(status) : new Error(status);
    } catch (error) {
      if (attempt >= RETRIES) throw new Error(`GET ${url} failed`, { cause: error });
      await sleep(attempt * (error instanceof BusyError ? BUSY_WAIT_MS : 1000));
    }
  }
}

/** The texts at `urls`, one at a time with `pauseMs` between them, for a site that limits how often it answers. */
export async function fetchSlowly(urls: readonly string[], pauseMs: number): Promise<string[]> {
  const texts: string[] = [];
  for (const url of urls) {
    texts.push(await fetchText(url));
    await sleep(pauseMs);
  }
  return texts;
}
