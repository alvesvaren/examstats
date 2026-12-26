/** Maps `items` through `fn` with at most `limit` calls in flight, keeping the order of `items`. */
export async function mapConcurrent<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

/** A site where more than this share of the pages fail is down or has changed. */
const MAX_FAILED_SHARE = 0.02;

/**
 * Maps `items` through `read` with at most `limit` calls in flight. Leaves out the few that fail and tells `onLeftOut`,
 * so one broken page does not stop a whole site from being read. Throws when more than one fails and they are a larger
 * share than {@link MAX_FAILED_SHARE}.
 */
export async function readMost<T, R>(
  items: readonly T[],
  limit: number,
  onLeftOut: (error: unknown) => void,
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
  return results.flat();
}
