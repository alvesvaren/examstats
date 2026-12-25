import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";

export const HEADERS = { "User-Agent": "u345 course stats (+https://github.com/alvesvaren/examstats)" };
export const TIMEOUT_MS = 60_000;
const FINAL_STATUSES = [400, 401, 403, 404];
const BUSY_STATUSES = [429, 503];
const BUSY_WAIT_MS = 70_000;
/** Dropbox returns 200 with HTML for removed files when fetched with `dl=1`. */
const DROPBOX_FILE = /^https:\/\/www\.dropbox\.com\/(s|scl\/fi)\//;
const LOGIN_PAGE = /^https:\/\/[^/]*\blogin\.|\/login(\/|\?|$)/;

/** Canvas returns 403 when rate-limited with `x-rate-limit-remaining: 0`, which is transient. */
const statusOf = ({ status, headers }: Response) =>
  status === 403 && Number(headers.get("x-rate-limit-remaining") ?? 1) <= 0 ? 429 : status;

const waitAfter = (attempt: number, status: number) => attempt * (BUSY_STATUSES.includes(status) ? BUSY_WAIT_MS : 1000);

class StatusError extends Error {
  readonly status: number;
  constructor(response: Response) {
    super(`${response.status} ${response.statusText}`);
    this.status = statusOf(response);
  }
}

export async function retry<T>(
  fn: (attempt: number) => Promise<T>,
  {
    retries = 3,
    delay = (attempt) => attempt * 1000,
    shouldRetry = () => true,
    onRetry,
  }: {
    retries?: number;
    delay?: (attempt: number, error: unknown) => number;
    shouldRetry?: (error: unknown) => boolean;
    onRetry?: (error: unknown, delayMs: number) => void;
  } = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error)) throw error;
      const ms = delay(attempt, error);
      onRetry?.(error, ms);
      await sleep(ms);
    }
  }
}

function decodeBytes(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Fetches text with UTF-8/windows-1252 fallback, retrying transient failures and rate limits. */
export async function fetchText(url: string, init: Omit<RequestInit, "signal"> = {}): Promise<string> {
  try {
    return await retry(
      async () => {
        const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (response.ok) return decodeBytes(await response.arrayBuffer());
        throw new StatusError(response);
      },
      {
        shouldRetry: (error) => !(error instanceof StatusError && FINAL_STATUSES.includes(error.status)),
        delay: (attempt, error) => waitAfter(attempt, error instanceof StatusError ? error.status : 0),
      },
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${init.method ?? "GET"} ${url} failed: ${reason}`, { cause: error });
  }
}

export const fetchJson = async <T>(url: string, schema: z.ZodType<T>, init?: Omit<RequestInit, "signal">): Promise<T> =>
  schema.parse(JSON.parse(await fetchText(url, init)));

/** Fetches text, returning null on final HTTP statuses and pausing `pauseMs` afterwards. */
export async function openText(url: string, pauseMs: number): Promise<string | null> {
  try {
    return await fetchText(url);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause instanceof StatusError && FINAL_STATUSES.includes(cause.status)) return null;
    throw error;
  } finally {
    await sleep(pauseMs);
  }
}

export type Access = "open" | "login" | "gone";

/** Checks whether `url` is publicly readable, login-gated, or gone; unanswered errors default to open. */
export async function accessTo(url: string, pauseMs = 0): Promise<Access> {
  const isDropbox = DROPBOX_FILE.test(url);
  const target = new URL(url);
  if (isDropbox) target.searchParams.set("dl", "1");
  try {
    for (let attempt = 1; ; attempt++) {
      let status = 0;
      try {
        const response = await fetch(target.href, { method: "HEAD", signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (isDropbox && response.ok && response.headers.get("content-type")?.startsWith("text/html")) return "gone";
        if (LOGIN_PAGE.test(response.url)) return "login";
        if (response.ok) return "open";
        status = statusOf(response);
        if (FINAL_STATUSES.includes(status)) return "gone";
      } catch {
        // Transient network error says nothing about the file.
      }
      if (attempt >= 3) return "open";
      await sleep(waitAfter(attempt, status));
    }
  } finally {
    if (pauseMs > 0) await sleep(pauseMs);
  }
}
