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
import { warsawToday } from "@/lib/today";

// Wpisy, o które nikt nie zapytał: dodane przez starą wersję albo zlecenie stałe z datą
// dnia, w którym podano saldo, już po tej chwili. Wersja 2.0 zapisuje przy takich wpisach
// odpowiedź (`moment`), więc jej brak znaczy „nikt nie zapytał”. Konta, na których
// wszystko z tego dnia było już wpisane, pytań nie potrzebują.

export interface MissedEntry {
  id: Id;
  question: BalanceQuestion;
}

async function findMissed(session: ServerSession, answer: BalanceAnswer) {
  const { supabase, user } = session;
  const { error, accounts } = await loadBalances(session);
  if (error) return fail(error);
  const unsure = accounts.filter((a) => a.opening_at !== null && !a.opening_complete);
  if (unsure.length === 0) return done(null);

  const [known, rows] = await Promise.all([
    loadCategories(session),
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("user_id", user.id)
      .is("moment", null)
      .in("date", [...new Set(unsure.map((account) => account.opening_date))])
      .order("created_at")
      .order("id"),
  ]);
  if (known.error) return fail(known.error);
  if (rows.error) return fail(errorMessage(rows.error));

  const byId = new Map(known.categories.map((c) => [c.id, c]));
  const today = warsawToday();
  for (const entry of (rows.data ?? []) as Entry[]) {
    const category = categoryOf(entry, byId);
    const saved = entryMovement(entry, category?.type);
    const account = findAccount(unsure, entry.account_id);
    if (saved.length === 0 || account?.opening_date !== saved[0].date) continue;
    // Baza liczy go już do salda. Zapisany przed jego podaniem nic nie zmienia, więc nie
    // ma o co pytać.
    const { outcomes } = settle({ accounts, before: saved, after: [], today, now: new Date(), answer: {} });
    if (outcomes[0].included) continue;

    const [{ amount }] = saved;
    const settlement = settle({
      accounts: accounts.map((a) =>
        a.id === account.id ? { ...a, balance: a.balance - amount } : a
      ),
      before: [],
      after: saved.map((change) => ({ ...change, moment: null })),
      today,
      now: new Date(),
      answer,
    });
    return done({ entry, category, amount, settlement });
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
      kind: "entry",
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
  const marked = await supabase
    .from("transactions")
    .update({ moment: value.settlement.moments[0] })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("moment", null);
  return marked.error ? fail(errorMessage(marked.error)) : nextMissed(session);
}
