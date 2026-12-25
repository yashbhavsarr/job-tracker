export async function readPages<T>(query: {
  range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>;
}) {
  const rows: T[] = [];
  const size = 500;
  // The API can cap a page below the requested size. Use the exact count when available.
  for (;;) {
    const { data, error, count } = await query.range(rows.length, rows.length + size - 1);
    if (error || !data) return null;
    if (data.length === 0) return count !== null && rows.length < count ? null : rows;
    rows.push(...data);
    if (rows.length === count) return rows;
  }
}
