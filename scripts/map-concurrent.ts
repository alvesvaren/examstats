/** Maps `items` through `fn` with at most `limit` calls in flight, preserving order. */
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

/** Maps `items` through `read`, skipping isolated failures up to `maxFailedShare` (min 1) before throwing. */
export async function readMost<T, R>(
  items: readonly T[],
  limit: number,
  onLeftOut: (error: unknown) => void,
  read: (item: T) => Promise<R>,
  maxFailedShare = 0.02,
): Promise<R[]> {
  let failures = 0;
  const results = await mapConcurrent(items, limit, async (item) => {
    try {
      return [await read(item)];
    } catch (error) {
      if (++failures > Math.max(1, items.length * maxFailedShare)) throw error;
      onLeftOut(error);
      return [];
    }
  });
  return results.flat();
}
