import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";

const RETRIES = 3;
export const TIMEOUT_MS = 60_000;
export const HEADERS = { "User-Agent": "u345 course stats (+https://github.com/alvesvaren/examstats)" };
/** How a site says that it gets too many requests. */
const BUSY_STATUSES = [429, 503];
/** Sites count requests per minute, so a busy one gets more than a minute to itself. */
const BUSY_WAIT_MS = 70_000;

/** Answers that stay the same however often one asks. */
export const FINAL_STATUSES = [400, 401, 403, 404];

/**
 * The status of a response. Canvas also answers 403 to someone who asks too much, with nothing left in this header, and
 * that is not final.
 */
const statusOf = ({ status, headers }: Response) =>
  status === 403 && Number(headers.get("x-rate-limit-remaining") ?? 1) <= 0 ? 429 : status;

export class StatusError extends Error {
  readonly status: number;
  constructor(response: Response) {
    super(`${response.status} ${response.statusText}`);
    this.status = statusOf(response);
  }
}

/** How long to wait before the next attempt, much longer when the site is busy. */
const waitAfter = (attempt: number, status: number) => attempt * (BUSY_STATUSES.includes(status) ? BUSY_WAIT_MS : 1000);

export interface RetryOptions {
  attempts?: number;
  delay?: (attempt: number, error: unknown) => number;
  shouldRetry?: (error: unknown) => boolean;
  onRetry?: (error: unknown, delayMs: number) => Promise<void> | void;
}

/** Runs `fn`, retrying on failure up to `attempts` times with a pause from `delay`. */
export async function retry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { attempts = RETRIES, delay = (attempt) => attempt * 1000, shouldRetry = () => true, onRetry } = options;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      const delayMs = delay(attempt, error);
      await onRetry?.(error, delayMs);
      await sleep(delayMs);
    }
  }
}

/** Dropbox answers 200 for a removed file too, and only a download tells: it is then a web page instead of the file. */
const DROPBOX_FILE = /^https:\/\/www\.dropbox\.com\/(s|scl\/fi)\//;

function downloadOf(url: string): string {
  const download = new URL(url);
  download.searchParams.set("dl", "1");
  return download.href;
}

/** Where Canvas sends a visitor who asks for a closed file, with the status of a page that opens. A file that does not exist gives 404. */
const LOGIN_PAGE = /^https:\/\/[^/]*\blogin\.|\/login(\/|\?|$)/;

/** Whether a file opens for anyone, only for those who sign in, or not at all. */
export type Access = "open" | "login" | "gone";

/**
 * Who can open `url`. Only an answer that says no counts, so a site that does not answer for a moment is asked again, and a
 * file whose site stays silent passes as open.
 */
export async function accessTo(url: string): Promise<Access> {
  const isDropbox = DROPBOX_FILE.test(url);
  const target = isDropbox ? downloadOf(url) : url;
  for (let attempt = 1; ; attempt++) {
    let status = 0;
    try {
      const response = await fetch(target, { method: "HEAD", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (isDropbox && response.ok && response.headers.get("content-type")?.startsWith("text/html")) return "gone";
      if (LOGIN_PAGE.test(response.url)) return "login";
      if (response.ok) return "open";
      status = statusOf(response);
      if (FINAL_STATUSES.includes(status)) return "gone";
    } catch {
      // A timeout or a lost connection says nothing of the file.
    }
    if (attempt >= RETRIES) return "open";
    await sleep(waitAfter(attempt, status));
  }
}

/** Reads the pages that older sites still have in the encoding from before UTF-8 as well. */
function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const errorStatus = (error: unknown) => (error instanceof StatusError ? error.status : 0);

/** The text at `url`. Tries again after a failure, waiting longer each time, and much longer when the site is busy. */
export async function fetchText(url: string, init: Omit<RequestInit, "signal"> = {}): Promise<string> {
  try {
    return await retry(
      async () => {
        const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (response.ok) return decode(await response.arrayBuffer());
        throw new StatusError(response);
      },
      {
        shouldRetry: (error) => !FINAL_STATUSES.includes(errorStatus(error)),
        delay: (attempt, error) => waitAfter(attempt, errorStatus(error)),
      },
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${init.method ?? "GET"} ${url} failed: ${reason}`, { cause: error });
  }
}

/** Fetches JSON from `url` and validates it against `schema`. */
export async function fetchJson<T>(url: string, schema: z.ZodType<T>, init?: Omit<RequestInit, "signal">): Promise<T> {
  return schema.parse(JSON.parse(await fetchText(url, init)));
}

/** The text at `url`, or null when the site keeps it from visitors or no longer has it. */
export async function openText(url: string, pauseMs = 0): Promise<string | null> {
  try {
    return await fetchText(url);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause instanceof StatusError && FINAL_STATUSES.includes(cause.status)) return null;
    throw error;
  } finally {
    if (pauseMs > 0) await sleep(pauseMs);
  }
}
