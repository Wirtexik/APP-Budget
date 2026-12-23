import "server-only";

import { findAccount, type Account } from "@/lib/accounts";
import { ENTRY_COLUMNS, type Category, type Entry } from "@/lib/budget";
import { groupEntries } from "@/lib/entry-groups";
import { errorMessage } from "@/lib/errors";
import {
  isNarrowed,
  isPlain,
  knownAccount,
  selectGroups,
  selectTransfers,
  showsTransfers,
  sliceRows,
  wholeDays,
  isDateKey,
  type HistoryQuery,
} from "@/lib/history-query";
import { mergeRows, summarize, type HistoryRow, type HistorySummary } from "@/lib/history-rows";
import { PAGE_SIZE, fetchAllPages } from "@/lib/paging";
import { loadAccounts } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import type { ServerSession } from "@/lib/server/session";
import { loadTransfers } from "@/lib/server/transfers";
import { transferRow } from "@/lib/transfers";

/** Ile wpisów pobiera pierwsza porcja pełnej historii i ile wierszy ma strona wyników. */
const ROWS = 200;
const GROUPS = 100;

export interface HistoryPage {
  error: string | null;
  rows: HistoryRow[];
  next: string | null;
  /** Suma wszystkich wyników, nie tylko tej strony; null dla pełnej historii. */
  summary: HistorySummary | null;
}

const failed = (error: string): HistoryPage => ({ error, rows: [], next: null, summary: null });

// Baza zawęża to, co potrafi (konto, daty, kategorie, zlecenia), a resztę (szukanie
// bez polskich znaków, typ, kwotę po łączeniu) robi `selectGroups`.
function baseQuery({ supabase, user }: ServerSession, query: HistoryQuery, account?: Account) {
  let rows = supabase.from("transactions").select(ENTRY_COLUMNS).eq("user_id", user.id);
  if (account?.is_main) rows = rows.or(`account_id.is.null,account_id.eq.${account.id}`);
  else if (account) rows = rows.eq("account_id", account.id);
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

// Kolejna porcja pełnej historii, zakończona pełnym dniem, razem z transferami
// z tych samych dni. Porcja rośnie, gdyby jeden dzień miał więcej wpisów niż limit.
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

    const rows = (data ?? []) as Entry[];
    const page = wholeDays(rows, limit);
    if (!page && limit < PAGE_SIZE) continue;
    const next = page ? page.next : rows[rows.length - 1].date.slice(0, 10);
    // Bez `next` to ostatnia strona, więc bierze też wszystkie starsze transfery.
    const moved = await loadTransfers(session, { before, from: next });
    if (moved.error) return failed(moved.error);
    const groups = groupEntries(page?.items ?? rows, byId, merge);
    return {
      error: null,
      rows: mergeRows(groups, moved.transfers.map(transferRow), null),
      next,
      summary: null,
    };
  }
}

const NO_ENTRIES = { error: null, rows: [] as Entry[] };
const NO_TRANSFERS = { error: null, transfers: [] };

export async function loadHistory(
  session: ServerSession,
  asked: HistoryQuery,
  { merge, cursor }: { merge: boolean; cursor: string | null }
): Promise<HistoryPage> {
  const [{ error, categories }, known] = await Promise.all([
    loadCategories(session),
    loadAccounts(session),
  ]);
  const unavailable = error ?? known.error;
  if (unavailable) return failed(unavailable);
  const { accounts } = known;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const query = knownAccount(asked, accounts);

  if (isPlain(query)) {
    const before = cursor && isDateKey(cursor) ? cursor : null;
    return loadPlain(session, query, before, byId, merge);
  }

  const account = query.accountId ? findAccount(accounts, query.accountId) : undefined;
  const [entries, moved] = await Promise.all([
    query.transfersOnly
      ? NO_ENTRIES
      : fetchAllPages<Entry>((from, to) => baseQuery(session, query, account).range(from, to)),
    showsTransfers(query) ? loadTransfers(session, query) : NO_TRANSFERS,
  ]);
  const failure = entries.error ?? moved.error;
  if (failure) return failed(failure);

  const rows = mergeRows(
    selectGroups(entries.rows, byId, query, merge),
    selectTransfers(moved.transfers, accounts, query),
    query.sort
  );
  const { items, next } = sliceRows(rows, query, cursor, GROUPS);
  return {
    error: null,
    rows: items,
    next,
    summary: isNarrowed(query) ? summarize(rows) : null,
  };
}
