import "server-only";

import { cache } from "react";

import type { AccountWithBalance, EntryFlow } from "@/lib/accounts";
import { ENTRY_COLUMNS, type Entry } from "@/lib/budget";
import {
  flowStart,
  paymentHorizon,
  upcomingPayments,
  type Payment,
  type PlannedRow,
} from "@/lib/dashboard";
import { groupEntries, type EntryGroup } from "@/lib/entry-groups";
import { errorMessage } from "@/lib/errors";
import { wholeDays } from "@/lib/history-query";
import { fetchAllPages } from "@/lib/paging";
import type { UpcomingOccurrence } from "@/lib/recurring";
import { loadBalances } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import type { Refund } from "@/lib/refunds";
import { withFriendLinks } from "@/lib/server/friend-links";
import { loadRefundFlows } from "@/lib/server/refunds";
import type { ServerSession } from "@/lib/server/session";
import { loadTransfers } from "@/lib/server/transfers";
import type { Transfer } from "@/lib/transfers";

// Dane Pulpitu. Każda część ma własny błąd, więc jedno nieudane zapytanie nie
// zabiera całego widoku.

/** Tyle najnowszych wpisów wystarcza na kilka wierszy listy, także połączonych. */
const RECENT_ROWS = 60;
const RECENT_GROUPS = 5;

/** Wpisy z ostatnich 12 miesięcy (albo od `from`) do dziś, tylko kolumny potrzebne do sum. */
export const loadFlows = (
  { supabase, user }: ServerSession,
  today: string,
  from = flowStart(today)
) =>
  fetchAllPages<EntryFlow>((first, last) =>
    supabase
      .from("transactions")
      .select("amount, refunded, date, category_id, account_id")
      .eq("user_id", user.id)
      .gte("date", from)
      .lte("date", today)
      .order("date")
      .order("id")
      .range(first, last)
  );

export interface TotalResult {
  error: string | null;
  accounts: AccountWithBalance[];
  /** Potrzebne do linii trendu; puste, gdy żaden transfer nie mógł zmienić sumy. */
  transfers: Transfer[];
  refunds: Refund[];
}

/** Salda na kafel „Na kontach”. */
export async function loadTotal(session: ServerSession, today: string): Promise<TotalResult> {
  const range = { from: flowStart(today), to: today };
  const [{ error, accounts }, returned] = await Promise.all([
    loadBalances(session),
    loadRefundFlows(session, range),
  ]);
  const refunds = returned.rows;
  const failure = error ?? returned.error;
  // Suma obejmuje widoczne konta, więc zmienia ją tylko transfer z kontem schowanym.
  if (failure || !accounts.some((account) => account.is_hidden)) {
    return { error: failure, accounts, transfers: [], refunds };
  }
  const moved = await loadTransfers(session, range);
  return { error: moved.error, accounts, transfers: moved.transfers, refunds };
}

export interface PaymentsResult {
  error: string | null;
  payments: Payment[];
}

// Zlecenia stałe i wpisy z przyszłą datą. `cache`: w jednym żądaniu pyta o nie
// i nagłówek (fragment `@platnosci`), i sam widok.
export const loadPayments = cache(
  async (session: ServerSession, today: string): Promise<PaymentsResult> => {
    const { supabase, user } = session;
    const until = paymentHorizon(today);
    const [{ error, categories }, occurrences, planned] = await Promise.all([
      loadCategories(session),
      supabase.rpc("upcoming_recurring", { p_until: until }),
      supabase
        .from("transactions")
        .select("id, amount, date, category_id, description")
        .eq("user_id", user.id)
        .gt("date", today)
        .lte("date", until)
        .order("date")
        .order("id"),
    ]);
    if (error) return { error, payments: [] };
    const failure = occurrences.error ?? planned.error;
    if (failure) return { error: errorMessage(failure), payments: [] };

    return {
      error: null,
      payments: upcomingPayments(
        (occurrences.data ?? []) as UpcomingOccurrence[],
        (planned.data ?? []) as PlannedRow[],
        new Map(categories.map((c) => [c.id, c])),
        today
      ),
    };
  }
);

export interface RecentResult {
  error: string | null;
  groups: EntryGroup[];
}

/** Kilka ostatnich wierszy listy, bez wpisów z przyszłą datą. */
export async function loadRecent(
  session: ServerSession,
  today: string,
  merge: boolean
): Promise<RecentResult> {
  const { supabase, user } = session;
  const [{ error, categories }, latest] = await Promise.all([
    loadCategories(session),
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("user_id", user.id)
      .lte("date", today)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(RECENT_ROWS),
  ]);
  if (error) return { error, groups: [] };
  if (latest.error) return { error: errorMessage(latest.error), groups: [] };

  // Ostatni dzień porcji bywa niepełny, a wtedy „×3” byłoby zaniżone.
  const rows = (latest.data ?? []) as Entry[];
  const complete = await withFriendLinks(session, wholeDays(rows, RECENT_ROWS)?.items ?? rows);
  if (complete.error) return { error: complete.error, groups: [] };
  const groups = groupEntries(complete.entries, new Map(categories.map((c) => [c.id, c])), merge);
  return { error: null, groups: groups.slice(0, RECENT_GROUPS) };
}
