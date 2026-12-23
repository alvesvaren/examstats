import { mapConcurrent } from "../map-concurrent.ts";
import type { OnLeftOut } from "./source.ts";

/** A site where more than this share of the pages fail is down or has changed. */
const MAX_FAILED_SHARE = 0.02;

/**
 * Maps `items` through `read` with at most `limit` calls in flight. Leaves out the few that fail and tells `onLeftOut`,
 * so one broken page does not stop a whole site from being read. Throws when more than one fails and they are a larger share than that.
 */
export async function readMost<T, R>(
  items: readonly T[],
  limit: number,
  onLeftOut: OnLeftOut,
  read: (item: T) => Promise<R>,
): Promise<R[]> {
  const failures: unknown[] = [];
  const results = await mapConcurrent(items, limit, async (item) => {
    try {
      return [await read(item)];
    } catch (error) {
      failures.push(error);
      if (failures.length > Math.max(1, items.length * MAX_FAILED_SHARE)) throw error;
      onLeftOut(error);
      return [];
    }
  });
  return results.flatMap((result) => result);
}
