import "server-only";

import { cache } from "react";

import { TRANSACTION_COLUMNS, type Category, type Transaction } from "@/lib/budget";
import { groupEntries, type EntryGroup } from "@/lib/entry-groups";
import { errorMessage } from "@/lib/errors";
import {
  isNarrowed,
  isPlain,
  selectGroups,
  sliceGroups,
  summarize,
  wholeDays,
  isDateKey,
  type HistoryQuery,
  type HistorySummary,
} from "@/lib/history-query";
import { PAGE_SIZE, fetchAllPages } from "@/lib/paging";
import type { ServerSession } from "@/lib/server/session";

/** Ile wpisów pobiera pierwsza porcja pełnej historii i ile wierszy ma strona wyników. */
const ROWS = 200;
const GROUPS = 100;

export interface HistoryPage {
  error: string | null;
  groups: EntryGroup[];
  next: string | null;
  /** Suma wszystkich wyników, nie tylko tej strony; null dla pełnej historii. */
  summary: HistorySummary | null;
}

export interface CategoriesResult {
  error: string | null;
  categories: Category[];
}

const failed = (error: string): HistoryPage => ({ error, groups: [], next: null, summary: null });

export const loadCategories = cache(
  async ({ supabase, user }: ServerSession): Promise<CategoriesResult> => {
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, type")
      .eq("user_id", user.id)
      .order("name");
    return { error: error ? errorMessage(error) : null, categories: (data ?? []) as Category[] };
  }
);

// Baza zawęża to, co potrafi (daty, kategorie, zlecenia), a resztę (szukanie bez
// polskich znaków, typ, kwotę po łączeniu) robi `selectGroups`.
function baseQuery({ supabase, user }: ServerSession, query: HistoryQuery) {
  let rows = supabase.from("transactions").select(TRANSACTION_COLUMNS).eq("user_id", user.id);
  if (query.from) rows = rows.gte("date", query.from);
  if (query.to) rows = rows.lte("date", query.to);
  if (query.categoryIds.length > 0) rows = rows.in("category_id", query.categoryIds);
  if (query.recurring) rows = rows.not("recurring_rule_id", "is", null);
  // Najnowsza data, w obrębie dnia najświeżej zapisany wpis; `id` dopina stabilność.
  return rows
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
}

// Kolejna porcja pełnej historii, zakończona pełnym dniem. Porcja rośnie, gdyby
// jeden dzień miał więcej wpisów niż limit.
async function loadPlain(
  session: ServerSession,
  query: HistoryQuery,
  before: string | null,
  byId: Map<string, Category>,
  merge: boolean
): Promise<HistoryPage> {
  for (let limit = ROWS; ; limit = Math.min(limit * 5, PAGE_SIZE)) {
    let request = baseQuery(session, query);
    if (before) request = request.lt("date", before);
    const { data, error } = await request.limit(limit);
    if (error) return failed(errorMessage(error));

    const rows = (data ?? []) as Transaction[];
    const page = wholeDays(rows, limit);
    if (!page && limit < PAGE_SIZE) continue;
    return {
      error: null,
      groups: groupEntries(page?.items ?? rows, byId, merge),
      next: page ? page.next : rows[rows.length - 1].date.slice(0, 10),
      summary: null,
    };
  }
}

export async function loadHistory(
  session: ServerSession,
  query: HistoryQuery,
  { merge, cursor }: { merge: boolean; cursor: string | null }
): Promise<HistoryPage> {
  if (isPlain(query)) {
    const { error, categories } = await loadCategories(session);
    if (error) return failed(error);
    const before = cursor && isDateKey(cursor) ? cursor : null;
    return loadPlain(session, query, before, new Map(categories.map((c) => [c.id, c])), merge);
  }

  const [{ error, categories }, all] = await Promise.all([
    loadCategories(session),
    fetchAllPages<Transaction>((from, to) => baseQuery(session, query).range(from, to)),
  ]);
  if (error ?? all.error) return failed((error ?? all.error)!);

  const groups = selectGroups(all.rows, new Map(categories.map((c) => [c.id, c])), query, merge);
  const { items, next } = sliceGroups(groups, query, cursor, GROUPS);
  return {
    error: null,
    groups: items,
    next,
    summary: isNarrowed(query) ? summarize(groups) : null,
  };
}
