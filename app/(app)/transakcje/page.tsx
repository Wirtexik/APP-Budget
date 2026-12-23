import { cookies } from "next/headers";

import { HistoryView } from "@/components/transactions/history-view";
import { sanitizeFilters } from "@/lib/filters";
import { historyQueryFromParams, type HistoryQuery } from "@/lib/history-query";
import { loadCategories, loadHistory } from "@/lib/server/history";
import { requireSession, type ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";
import { MERGE_COOKIE, isMerging } from "@/lib/ui-cookies";

// Kategorie z adresu mogą już nie istnieć (stary link). Bez tego lista byłaby
// pusta, a żaden widoczny filtr by tego nie tłumaczył.
async function knownCategories(session: ServerSession, query: HistoryQuery) {
  if (query.categoryIds.length === 0) return query;
  const { categories } = await loadCategories(session);
  return { ...query, ...sanitizeFilters(query, new Map(categories.map((c) => [c.id, c]))) };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TransactionsPage({ searchParams }: Props) {
  const [session, raw, store] = await Promise.all([requireSession(), searchParams, cookies()]);

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  const query = await knownCategories(session, historyQueryFromParams(params));
  const merge = isMerging(store.get(MERGE_COOKIE)?.value);

  const [{ categories }, page] = await Promise.all([
    loadCategories(session),
    loadHistory(session, query, { merge, cursor: null }),
  ]);

  return (
    <HistoryView
      query={query}
      categories={categories}
      page={page}
      merge={merge}
      today={warsawToday()}
    />
  );
}
