import "server-only";

import { cache } from "react";

import type { AccountInput, NewAccountInput } from "@/lib/account-input";
import type { Account, AccountWithBalance } from "@/lib/accounts";
import { toGrosze, type Id } from "@/lib/budget";
import { errorMessage, type ErrorOverrides } from "@/lib/errors";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Konta i ich salda. Salda liczy baza (`account_balances`), a dwa pierwsze konta
// zakłada `ensure_accounts` przy pierwszym otwarciu.

const ACCOUNT_COLUMNS =
  "id, name, kind, icon, color, is_main, is_hidden, opening_date, opening_at, opening_complete";

const ACCOUNT_ERRORS: ErrorOverrides = {
  "23503": "Konto ma wpisy, transfery albo cele, więc nie da się go usunąć. Możesz je schować.",
  "23505": "Masz już konto o tej nazwie.",
};

const NOT_FOUND = "Tego konta już nie ma. Odśwież stronę.";

export interface AccountsResult {
  error: string | null;
  /** Najpierw główne, dalej w kolejności dodania; także schowane. */
  accounts: Account[];
}

async function selectAccounts({ supabase, user }: ServerSession): Promise<AccountsResult> {
  const { data, error } = await supabase
    .from("accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("user_id", user.id)
    .order("is_main", { ascending: false })
    .order("created_at")
    .order("id")
    // Takie samo zapytanie GET w trakcie jednego renderu Next wykonuje tylko raz.
    // Własny sygnał to wyłącza; bez niego odczyt zaraz po założeniu kont
    // dostawałby poprzednią, pustą odpowiedź.
    .abortSignal(new AbortController().signal);
  return { error: error ? errorMessage(error) : null, accounts: (data ?? []) as Account[] };
}

export const loadAccounts = cache(async (session: ServerSession): Promise<AccountsResult> => {
  const known = await selectAccounts(session);
  if (known.error || known.accounts.some((account) => account.is_main)) return known;

  const { error } = await session.supabase.rpc("ensure_accounts");
  return error ? { error: errorMessage(error), accounts: [] } : selectAccounts(session);
});

export interface BalancesResult {
  error: string | null;
  accounts: AccountWithBalance[];
}

export async function loadBalances(session: ServerSession): Promise<BalancesResult> {
  const [{ error, accounts }, balances] = await Promise.all([
    loadAccounts(session),
    session.supabase.rpc("account_balances"),
  ]);
  if (error) return { error, accounts: [] };
  if (balances.error) return { error: errorMessage(balances.error), accounts: [] };

  const rows = (balances.data ?? []) as { account_id: Id; balance: number }[];
  const byId = new Map(rows.map((row) => [row.account_id, toGrosze(row.balance)]));
  // Konta założone przed chwilą mogą nie mieć jeszcze wiersza; mają saldo 0.
  return {
    error: null,
    accounts: accounts.map((account) => ({ ...account, balance: byId.get(account.id) ?? 0 })),
  };
}

const appearance = ({ name, kind, icon, color }: AccountInput) => ({ name, kind, icon, color });

export async function addAccount(
  { supabase, user }: ServerSession,
  input: NewAccountInput
): Promise<Outcome<null>> {
  const { error } = await supabase.from("accounts").insert({
    ...appearance(input),
    user_id: user.id,
    opening_balance: input.balance,
    opening_date: input.date,
    // Saldo na wcześniejszy dzień to stan z jego początku, więc liczą się wszystkie wpisy
    // z tą datą. Dla dzisiejszego baza zapisuje chwilę, a aplikacja o resztę pyta.
    opening_complete: input.date < warsawToday(),
  });
  return error ? fail(errorMessage(error, ACCOUNT_ERRORS)) : done(null);
}

export async function updateAccount(
  { supabase, user }: ServerSession,
  id: Id,
  input: AccountInput
): Promise<Outcome<null>> {
  const { data, error } = await supabase
    .from("accounts")
    .update({ ...appearance(input), is_hidden: input.hidden })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) {
    return fail(
      errorMessage(error, { ...ACCOUNT_ERRORS, "23514": "Konta głównego nie da się schować." })
    );
  }
  return data.length ? done(null) : fail(NOT_FOUND);
}


export async function removeAccount(
  { supabase, user }: ServerSession,
  id: Id
): Promise<Outcome<null>> {
  const { data, error } = await supabase
    .from("accounts")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error, ACCOUNT_ERRORS));
  // Głównego konta baza nie usuwa, tylko zwraca 0 wierszy.
  return data.length ? done(null) : fail("Tego konta nie da się usunąć.");
}
