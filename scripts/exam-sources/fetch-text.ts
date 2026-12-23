import { setTimeout as sleep } from "node:timers/promises";

const RETRIES = 3;
const TIMEOUT_MS = 60_000;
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

/** Who can open `url`. Only an answer that says no counts, not a site that is down for a moment. */
export async function accessTo(url: string): Promise<Access> {
  const isDropbox = DROPBOX_FILE.test(url);
  try {
    const response = await fetch(isDropbox ? downloadOf(url) : url, { method: "HEAD", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (isDropbox && response.ok && response.headers.get("content-type")?.startsWith("text/html")) return "gone";
    if (LOGIN_PAGE.test(response.url)) return "login";
    return FINAL_STATUSES.includes(statusOf(response)) ? "gone" : "open";
  } catch {
    return "open";
  }
}

export class StatusError extends Error {
  readonly status: number;
  constructor(response: Response) {
    super(`${response.status} ${response.statusText}`);
    this.status = statusOf(response);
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

/** The text at `url`. Tries again after a failure, waiting longer each time, and much longer when the site is busy. */
export async function fetchText(url: string, init: Omit<RequestInit, "signal"> = {}): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.ok) return decode(await response.arrayBuffer());
      throw new StatusError(response);
    } catch (error) {
      const status = error instanceof StatusError ? error.status : 0;
      if (attempt >= RETRIES || FINAL_STATUSES.includes(status)) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`${init.method ?? "GET"} ${url} failed: ${reason}`, { cause: error });
      }
      await sleep(attempt * (BUSY_STATUSES.includes(status) ? BUSY_WAIT_MS : 1000));
    }
  }
}
