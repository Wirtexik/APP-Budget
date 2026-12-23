import type { PostgrestError } from "@supabase/supabase-js";

import type { Id } from "@/lib/budget";
import { errorMessage } from "@/lib/errors";

// PostgREST zwraca najwyżej `max_rows` wierszy na zapytanie (w Supabase
// domyślnie 1000), więc dłuższe listy pobieramy partiami; bez tego wyniki po
// cichu gubiłyby wpisy ponad limit. Niepełna partia oznacza koniec danych.
export const PAGE_SIZE = 1000;

type Response = PromiseLike<{ data: unknown[] | null; error: PostgrestError | null }>;
type PageQuery = (from: number, to: number) => Response;

/** Wszystkie wiersze zapytania. Musi mieć pełne sortowanie – inaczej partie się rozjadą. */
export async function fetchAllPages<T>(
  query: PageQuery
): Promise<{ error: string | null; rows: T[] }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await query(from, from + PAGE_SIZE - 1);
    if (error) return { error: errorMessage(error), rows: [] };
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return { error: null, rows };
  }
}

/** Tyle id mieści się w adresie jednego zapytania. */
const IDS_PER_QUERY = 100;

/** Wiersze o podanych id, bez kolejności. */
export async function fetchByIds<T>(
  ids: Id[],
  query: (ids: Id[]) => Response
): Promise<{ error: string | null; rows: T[] }> {
  const unique = [...new Set(ids)];
  const parts: Id[][] = [];
  for (let i = 0; i < unique.length; i += IDS_PER_QUERY) parts.push(unique.slice(i, i + IDS_PER_QUERY));
  const results = await Promise.all(parts.map(query));
  const failure = results.find(({ error }) => error)?.error;
  if (failure) return { error: errorMessage(failure), rows: [] };
  return { error: null, rows: results.flatMap(({ data }) => (data ?? []) as T[]) };
}
