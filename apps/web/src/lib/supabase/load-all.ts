type PageResult<T, E> = {
  data: T[] | null;
  error: E | null;
};

export async function loadAllPages<T, E = unknown>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T, E>>,
  pageSize = 200,
): Promise<{ data: T[]; error: E | null }> {
  const data: T[] = [];

  for (let from = 0; ; from += pageSize) {
    const page = await fetchPage(from, from + pageSize - 1);
    if (page.error) return { data: [], error: page.error };

    const rows = page.data ?? [];
    data.push(...rows);
    if (rows.length < pageSize) return { data, error: null };
  }
}
