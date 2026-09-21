import type { PostgrestError } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: PostgrestError | null }>;

/**
 * PostgREST corta respostas em 1000 linhas (max-rows). Busca página a página
 * até esgotar os registros. A query precisa ter ordenação estável (inclua uma
 * coluna única, como `id`, como desempate) para não repetir/perder linhas.
 */
export async function fetchAllRows<T>(
  buildPage: (from: number, to: number) => PageResult<T>,
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildPage(from, from + PAGE_SIZE - 1);
    if (error) return { data: [], error };
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return { data: all, error: null };
}
