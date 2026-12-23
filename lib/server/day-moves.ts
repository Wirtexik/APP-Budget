import "server-only";

import type { SaveResult } from "@/lib/action-result";
import type { BalanceAnswer } from "@/lib/balance-question";
import { ENTRY_COLUMNS, categoryOf, type Entry } from "@/lib/budget";
import { dayMoveError, movedMessage, planDayMove, type DayMove } from "@/lib/day-move";
import { groupEntries, groupTitle } from "@/lib/entry-groups";
import { errorMessage } from "@/lib/errors";
import { signedMoney } from "@/lib/money";
import { loadBalances } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";

const NOT_FOUND = "Tego wpisu już nie ma w tym dniu albo zmienił się w innej karcie. Odśwież stronę.";

/** Przenosi takie same wpisy na inny dzień albo cofa przeniesienie. Zmienia tylko datę. */
export async function moveEntries(
  session: ServerSession,
  move: DayMove,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { supabase, user } = session;
  const [known, balances, found] = await Promise.all([
    loadCategories(session),
    loadBalances(session),
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("user_id", user.id)
      .eq("date", move.from)
      .in("id", move.ids),
  ]);
  const unavailable = known.error ?? balances.error;
  if (unavailable) return fail(unavailable);
  if (found.error) return fail(errorMessage(found.error));

  const rows = new Map(((found.data ?? []) as Entry[]).map((entry) => [entry.id, entry]));
  const entries = move.ids.flatMap((id) => rows.get(id) ?? []);
  if (entries.length < move.ids.length) return fail(NOT_FOUND);

  const today = warsawToday();
  const categoryById = new Map(known.categories.map((c) => [c.id, c]));
  for (const entry of entries) {
    const error = dayMoveError(entry, categoryOf(entry, categoryById), move.to, today);
    if (error) return fail(error);
  }

  const { settlement, patches, amount } = planDayMove(entries, move, {
    categoryById,
    accounts: balances.accounts,
    today,
    now: new Date(),
    answer,
  });
  const [group] = groupEntries(entries, categoryById, true);
  const title = groupTitle(group, categoryOf(entries[0], categoryById));
  if (settlement.open.length > 0) {
    const subject = `${title}, ${signedMoney(amount)}`;
    return done({
      state: "question",
      question: { kind: "entry", subject, choices: settlement.open },
    });
  }

  // Zwykle jeden zapis. Drugi jest potrzebny, gdy takie same wpisy są z różnych kont i tylko
  // jednemu z nich ustawiono saldo akurat w tym dniu.
  for (const { ids, moment } of patches) {
    const saved = await supabase
      .from("transactions")
      .update({ date: move.to, ...(moment !== undefined && { moment }) })
      .in("id", ids)
      .eq("user_id", user.id)
      // Wpis przeniesiony w tej samej chwili w innej karcie zostaje tam, gdzie jest.
      .eq("date", move.from)
      .select("id");
    if (saved.error) return fail(errorMessage(saved.error));
    // Przy braku uprawnień (RLS) baza nie zgłasza błędu, tylko zmienia 0 wierszy.
    if (saved.data.length < ids.length) return fail(NOT_FOUND);
  }
  return done({
    state: "saved",
    message: movedMessage(title, move, today),
    note: await correctBalances(session, settlement.corrections),
  });
}
