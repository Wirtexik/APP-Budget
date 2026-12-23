import type { PostgrestError } from "@supabase/supabase-js";

import { errorMessage } from "@/lib/errors";

// PostgREST zwraca najwyżej `max_rows` wierszy na zapytanie (w Supabase
// domyślnie 1000), więc dłuższe listy pobieramy partiami; bez tego wyniki po
// cichu gubiłyby wpisy ponad limit. Niepełna partia oznacza koniec danych.
export const PAGE_SIZE = 1000;

type PageQuery = (
  from: number,
  to: number
) => PromiseLike<{ data: unknown[] | null; error: PostgrestError | null }>;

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
