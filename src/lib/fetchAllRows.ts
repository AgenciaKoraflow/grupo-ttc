import type { PostgrestError } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

type PageResult<T> = PromiseLike<{
  data: T[] | null;
  error: PostgrestError | null;
  count?: number | null;
}>;

/**
 * PostgREST corta respostas em 1000 linhas (max-rows). Busca todas as páginas.
 *
 * A query precisa ter ordenação estável (inclua uma coluna única, como `id`,
 * como desempate) e usar `.select(cols, { count: 'exact' })`: a contagem da
 * primeira página permite buscar as demais em paralelo. Sem `count`, cai para
 * busca sequencial.
 */
export async function fetchAllRows<T>(
  buildPage: (from: number, to: number) => PageResult<T>,
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const first = await buildPage(0, PAGE_SIZE - 1);
  if (first.error) return { data: [], error: first.error };

  const all: T[] = [...(first.data ?? [])];
  if (all.length < PAGE_SIZE) return { data: all, error: null };

  if (typeof first.count === 'number') {
    const offsets: number[] = [];
    for (let from = PAGE_SIZE; from < first.count; from += PAGE_SIZE) offsets.push(from);

    const pages = await Promise.all(offsets.map((from) => buildPage(from, from + PAGE_SIZE - 1)));
    for (const page of pages) {
      if (page.error) return { data: [], error: page.error };
      all.push(...(page.data ?? []));
    }
    return { data: all, error: null };
  }

  for (let from = PAGE_SIZE; ; from += PAGE_SIZE) {
    const { data, error } = await buildPage(from, from + PAGE_SIZE - 1);
    if (error) return { data: [], error };
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return { data: all, error: null };
}
