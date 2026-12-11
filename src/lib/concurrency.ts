/**
 * Like Promise.all over `items`, but with at most `limit` running at once, results in the same order. For per-row database work on
 * lists that can grow (a roster of students): unbounded, each one takes a connection and a large list exhausts the pool.
 */
export async function mapLimit<T, R>(items: readonly T[], limit: number, work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i], i);
    }
  });
  await Promise.all(lanes);
  return results;
}
