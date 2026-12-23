import "server-only";

import type { AccountWithBalance } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import {
  pendingTotal,
  settlingItems,
  settlingSince,
  type AccountToAlign,
} from "@/lib/alignment";
import { ENTRY_COLUMNS, fromGrosze, toGrosze, type Entry, type Id } from "@/lib/budget";
import { errorMessage } from "@/lib/errors";
import { money, signedMoney } from "@/lib/money";
import { loadBalances } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { loadTransfers } from "@/lib/server/transfers";
import { warsawToday } from "@/lib/today";

export interface AlignmentResult {
  error: string | null;
  accounts: AccountToAlign[];
}

/** Konta z ostatnimi ruchami, których bank mógł jeszcze nie rozliczyć. */
export async function loadAccountsToAlign(
  session: ServerSession,
  today: string
): Promise<AlignmentResult> {
  const { supabase, user } = session;
  const from = settlingSince(today);
  const [balances, known, recent, moved] = await Promise.all([
    loadBalances(session),
    loadCategories(session),
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("user_id", user.id)
      .gte("date", from)
      .lte("date", today)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
    loadTransfers(session, { from, to: today }),
  ]);
  const error =
    balances.error ??
    known.error ??
    (recent.error ? errorMessage(recent.error) : null) ??
    moved.error;
  if (error) return { error, accounts: [] };

  const { accounts } = balances;
  const details = {
    entries: (recent.data ?? []) as Entry[],
    transfers: moved.transfers,
    categoryById: new Map(known.categories.map((c) => [c.id, c])),
    accounts,
    today,
  };
  return {
    error: null,
    accounts: accounts.map((account) => ({ ...account, settling: settlingItems(account, details) })),
  };
}

// Dzisiejsze wpisy bez konta dostają główne wprost: to saldo już je uwzględnia, więc
// lib/server/missed.ts nie zapyta o nie drugi raz.
async function markSettled(
  { supabase, user }: ServerSession,
  main: AccountWithBalance,
  today: string
) {
  const { error } = await supabase
    .from("transactions")
    .update({ account_id: main.id })
    .eq("user_id", user.id)
    .is("account_id", null)
    .eq("date", today);
  return error ? errorMessage(error) : null;
}

/**
 * Od dziś saldo liczy się od podanej kwoty (w złotych). `pending` – ruchy, których
 * bank jeszcze w niej nie ma; aplikacja dolicza je od razu.
 */
export async function alignAccount(
  session: ServerSession,
  id: Id,
  balance: number,
  pending: ReadonlySet<Id>
): Promise<Outcome<SaveResult>> {
  const today = warsawToday();
  const { error, accounts } = await loadAccountsToAlign(session, today);
  if (error) return fail(error);
  const account = accounts.find((a) => a.id === id);
  if (!account) return fail("Tego konta już nie ma. Odśwież stronę.");

  if (account.is_main) {
    const failure = await markSettled(session, account, today);
    if (failure) return fail(failure);
  }

  const later = pendingTotal(account.settling, pending);
  const target = toGrosze(balance) + later;
  const difference = target - account.balance;
  const saved = await session.supabase.rpc("set_account_balance", {
    p_account_id: id,
    p_balance: fromGrosze(target),
  });
  if (saved.error) return fail(errorMessage(saved.error));
  return done({
    state: "saved",
    message: `Saldo konta ${account.name}: ${money(target)}`,
    note:
      later !== 0
        ? `W banku ${money(toGrosze(balance))}, a ${signedMoney(later)} dopiero się rozliczy.`
        : difference !== 0
          ? `Zmiana o ${signedMoney(difference)}`
          : "Saldo się zgadzało.",
  });
}
