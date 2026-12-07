// Henter alle rækker i sider, så Supabase' standardgrænse (typisk 1000 rækker) ikke afkorter summer og optællinger i stilhed.
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function fetchAll<T = any>( // eslint-disable-line @typescript-eslint/no-explicit-any
  build: (from: number, to: number) => PromiseLike<{ data: any; error: { message: string } | null }>,
  pageSize = 1000, maxPages = 50,
): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let p = 0; p < maxPages; p++) {
    const { data, error } = await build(p * pageSize, p * pageSize + pageSize - 1);
    if (error) return { rows, error: error.message };
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return { rows, error: null };
}
