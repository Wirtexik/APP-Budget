import "server-only";

import { findAccount } from "@/lib/accounts";
import {
  entryMovement,
  settle,
  type BalanceAnswer,
  type BalanceQuestion,
} from "@/lib/balance-question";
import { ENTRY_COLUMNS, categoryOf, type Entry, type Id } from "@/lib/budget";
import { errorMessage } from "@/lib/errors";
import { signedMoney } from "@/lib/money";
import { loadBalances } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";

// Wpisy, o które nikt nie zapytał: dodane przez starą wersję albo zlecenie stałe
// z datą dnia, w którym ustawiono saldo konta głównego. Wersja 2.0 zapisuje konto
// zawsze wprost, a wyrównanie robi to samo z wpisami, które już uwzględnia, więc
// puste `account_id` z tego dnia znaczy „doszło później i bez pytania”.

/** Do tego dnia włącznie wyrównanie nie oznaczało jeszcze wpisów, więc nie ma jak ich odróżnić. */
const UNMARKED_UNTIL = "2026-12-23";

export interface MissedEntry {
  id: Id;
  question: BalanceQuestion;
}

async function findMissed(session: ServerSession, answer: BalanceAnswer) {
  const { supabase, user } = session;
  const { error, accounts } = await loadBalances(session);
  if (error) return fail(error);
  const main = findAccount(accounts, null);
  if (!main || main.opening_date <= UNMARKED_UNTIL) return done(null);

  const [known, created, rows] = await Promise.all([
    loadCategories(session),
    supabase.from("accounts").select("created_at").eq("id", main.id).eq("user_id", user.id).single(),
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("user_id", user.id)
      .is("account_id", null)
      .eq("date", main.opening_date)
      .order("created_at")
      .order("id"),
  ]);
  if (known.error) return fail(known.error);
  const failure = created.error ?? rows.error;
  if (failure) return fail(errorMessage(failure));

  const byId = new Map(known.categories.map((c) => [c.id, c]));
  // Wpisy starsze niż samo konto uwzględniło już jego założenie.
  const since = Date.parse(created.data?.created_at as string);
  for (const entry of (rows.data ?? []) as Entry[]) {
    const category = categoryOf(entry, byId);
    const movement = entryMovement(entry, category?.type);
    if (!movement || Date.parse(entry.created_at) <= since) continue;

    const { amount } = movement.changes[0];
    const settlement = settle({
      // Ten wpis jest już w saldzie, więc pytanie liczymy od salda bez niego.
      accounts: accounts.map((a) => (a.id === main.id ? { ...a, balance: a.balance - amount } : a)),
      before: null,
      after: movement,
      today: warsawToday(),
      answer,
    });
    return done({ entry, main, category, amount, settlement });
  }
  return done(null);
}

/** Najstarszy wpis, o który trzeba zapytać; null, gdy wszystko jest jasne. */
export async function nextMissed(session: ServerSession): Promise<Outcome<MissedEntry | null>> {
  const { error, value } = await findMissed(session, {});
  if (error !== null) return fail(error);
  if (!value) return done(null);
  const { entry, category, amount, settlement } = value;
  const title = entry.description?.trim() || (category?.name ?? "Wpis bez opisu");
  return done({
    id: entry.id,
    question: {
      kind: "new",
      subject: `${title}, ${signedMoney(amount)}`,
      choices: settlement.open,
    },
  });
}

/** Zapisuje odpowiedź i zwraca następny taki wpis. */
export async function settleMissed(
  session: ServerSession,
  id: Id,
  answer: BalanceAnswer
): Promise<Outcome<MissedEntry | null>> {
  const { error, value } = await findMissed(session, answer);
  if (error !== null) return fail(error);
  // Inny wpis albo brak odpowiedzi: w tym czasie coś się zmieniło, więc pytamy od nowa.
  if (!value || value.entry.id !== id || value.settlement.open.length > 0) return nextMissed(session);

  const { supabase, user } = session;
  const mark = (account_id: Id | null) =>
    supabase.from("transactions").update({ account_id }).eq("id", id).eq("user_id", user.id);
  const marked = await mark(value.main.id).is("account_id", null).select("id");
  if (marked.error) return fail(errorMessage(marked.error));
  if (marked.data.length > 0) {
    const warning = await correctBalances(session, value.settlement.corrections);
    if (warning) {
      // Bez poprawki salda pytanie musi wrócić.
      await mark(null);
      return fail(warning);
    }
  }
  return nextMissed(session);
}
