import { cookies } from "next/headers";

import { HistoryView } from "@/components/transactions/history-view";
import { sanitizeFilters } from "@/lib/filters";
import { historyQueryFromParams, knownAccount } from "@/lib/history-query";
import { loadAccounts } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { loadHistory } from "@/lib/server/history";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";
import { MERGE_COOKIE, isMerging } from "@/lib/ui-cookies";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TransactionsPage({ searchParams }: Props) {
  const [session, raw, store] = await Promise.all([requireSession(), searchParams, cookies()]);

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  const merge = isMerging(store.get(MERGE_COOKIE)?.value);
  const [{ categories }, { accounts }] = await Promise.all([
    loadCategories(session),
    loadAccounts(session),
  ]);

  // Kategorie i konto z adresu mogą już nie istnieć (stary link). Bez tego lista
  // byłaby pusta, a żaden widoczny filtr by tego nie tłumaczył.
  const asked = knownAccount(historyQueryFromParams(params), accounts);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const query = { ...asked, ...sanitizeFilters(asked, byId) };
  const page = await loadHistory(session, query, { merge, cursor: null });

  return (
    <HistoryView
      query={query}
      categories={categories}
      accounts={accounts}
      page={page}
      merge={merge}
      today={warsawToday()}
    />
  );
}
