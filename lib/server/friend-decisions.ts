import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import { findAccount } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import {
  arrivalDate,
  entryMovement,
  refundMovement,
  settle,
  type BalanceAnswer,
} from "@/lib/balance-question";
import { fromGrosze, toGrosze, type CategoryRef, type Entry, type Id } from "@/lib/budget";
import { unchangedNote } from "@/lib/entry-message";
import { errorMessage, type ErrorOverrides } from "@/lib/errors";
import type { AcceptFormValues, PayInput, RequestInput, SendInput } from "@/lib/friend-input";
import { friendTask } from "@/lib/friend-transfers";
import { money, signedMoney } from "@/lib/money";
import { loadBalances } from "@/lib/server/accounts";
import { ensureCategory, loadCategories } from "@/lib/server/categories";
import { removeEntry, resolveCategory } from "@/lib/server/entries";
import { STALE, findTransfer } from "@/lib/server/friend-transfers";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";

// Decyzje w sprawach ze znajomymi. Wspólny wiersz i własny zapis każdej osoby powstają
// w jednej funkcji bazy, więc jest albo jedno i drugie, albo nic. Tutaj są pytanie
// o saldo, kategoria i konto.

const NOT_FRIENDS = "Nie jesteście już znajomymi. Wyślij zaproszenie jeszcze raz.";
const GONE =
  "Wybrane konto, kategoria albo wydatek już nie istnieje. Odśwież stronę i wybierz ponownie.";
const SAVE_ERRORS: ErrorOverrides = {
  "23503": GONE,
  "23514": "Zwrot jest większy niż ten wydatek. Wybierz inny.",
};

/** Kategoria przyjętej darowizny; potem można ją zmienić jak w każdym wpisie. */
const INCOME_CATEGORY: CategoryRef = { name: "Inne przychody", type: "przychod" };

type Saved = PromiseLike<{ data: unknown; error: PostgrestError | null }>;

// Mój wydatek z przelewu. `save` woła funkcję bazy, która zapisuje go razem ze
// wspólnym wierszem; pusty wynik znaczy, że sprawa jest nieaktualna.
interface OwnColumns {
  p_category: Id;
  p_account: Id;
  p_moment: string | null;
}
async function saveExpense(
  session: ServerSession,
  { amount, title, ...input }: PayInput & { amount: number; title: string },
  answer: BalanceAnswer,
  save: (own: OwnColumns) => Saved,
  stale: string
): Promise<Outcome<SaveResult>> {
  const [known, balances] = await Promise.all([loadCategories(session), loadBalances(session)]);
  const unavailable = known.error ?? balances.error;
  if (unavailable) return fail(unavailable);
  const { accounts } = balances;
  const account = findAccount(accounts, input.accountId);
  if (!account) return fail(GONE);

  const today = warsawToday();
  const movement = {
    before: [],
    after: entryMovement(
      { amount, refunded: 0, date: input.date, account_id: account.id },
      "wydatek"
    ),
  };
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const subject = `${title}, ${signedMoney(-toGrosze(amount))}`;
    return done({ state: "question", question: { kind: "entry", subject, choices: open } });
  }

  const category = await resolveCategory(session, known.categories, {
    categoryValue: input.categoryValue,
    type: "wydatek",
  });
  if (category.error !== null) return category;

  const { data, error } = await save({
    p_category: category.value.id,
    p_account: account.id,
    p_moment: moments[0] ?? null,
  });
  if (error) return fail(errorMessage(error, SAVE_ERRORS));
  if (!data) return fail(stale);
  return done({
    state: "saved",
    message: `Zapisano przelew ${money(toGrosze(amount))}`,
    note:
      (await correctBalances(session, corrections)) ??
      unchangedNote(outcomes, movement, today) ??
      "Czeka na przyjęcie przez drugą osobę.",
  });
}

export const sendTransfer = (session: ServerSession, input: SendInput, answer: BalanceAnswer) =>
  saveExpense(
    session,
    input,
    answer,
    (own) =>
      session.supabase.rpc("send_friend_transfer", {
        p_friend: input.friendId,
        p_kind: input.kind,
        p_amount: input.amount,
        p_title: input.title,
        p_date: input.date,
        ...own,
      }),
    NOT_FRIENDS
  );

/** „Oddaję”: odpowiedź na prośbę o zwrot. */
export async function payRequest(
  session: ServerSession,
  id: Id,
  input: PayInput,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { error, value: request } = await findTransfer(session, id);
  if (error !== null) return fail(error);
  if (friendTask(request) !== "pay") return fail(STALE);
  return saveExpense(
    session,
    { ...input, amount: fromGrosze(request.amount), title: request.title },
    answer,
    (own) => session.supabase.rpc("pay_refund_request", { p_id: id, p_date: input.date, ...own }),
    STALE
  );
}

export async function requestRefund(
  { supabase }: ServerSession,
  { friendId, amount, title, expenseDate }: RequestInput
): Promise<Outcome<string>> {
  const { data, error } = await supabase.rpc("request_refund", {
    p_friend: friendId,
    p_amount: amount,
    p_title: title,
    p_expense_date: expenseDate,
  });
  if (error) return fail(errorMessage(error, SAVE_ERRORS));
  return data ? done(`Wysłano prośbę o ${money(toGrosze(amount))}`) : fail(NOT_FRIENDS);
}

// „Kolacja kosztuje teraz 50,00 zł.” – od razu widać, co zrobił zwrot.
async function costNote({ supabase, user }: ServerSession, expenseId: Id) {
  const { data } = await supabase
    .from("transactions")
    .select("amount, description")
    .eq("id", expenseId)
    .eq("user_id", user.id)
    .maybeSingle();
  const expense = data as Pick<Entry, "amount" | "description"> | null;
  return expense
    ? `${expense.description?.trim() || "Ten wydatek"} kosztuje teraz ${money(toGrosze(expense.amount))}.`
    : null;
}

/** „Przyjmij”: zwrot obniża wskazany wydatek, a bez niego przelew to przychód. */
export async function acceptTransfer(
  session: ServerSession,
  id: Id,
  { amount, accountId, expenseId }: AcceptFormValues,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const [found, balances] = await Promise.all([findTransfer(session, id), loadBalances(session)]);
  if (found.error !== null) return found;
  if (balances.error) return fail(balances.error);
  const transfer = found.value;
  // Nadawca mógł poprawić kwotę, gdy okno było już otwarte.
  if (friendTask(transfer) !== "accept" || transfer.date === null || transfer.amount !== amount) {
    return fail(STALE);
  }
  const { accounts } = balances;
  const account = findAccount(accounts, accountId);
  if (!account) return fail(GONE);

  const today = warsawToday();
  const date = arrivalDate(transfer.date, account, answer);
  const arrival = { account_id: account.id, amount: fromGrosze(amount), date };
  const movement = { before: [], after: refundMovement(arrival) };
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
    arriving: true,
  });
  if (open.length > 0) {
    const subject = `${transfer.friend}: ${transfer.title}, ${signedMoney(amount)}`;
    return done({ state: "question", question: { kind: "arrival", subject, choices: open } });
  }

  let category: Id | null = null;
  if (expenseId === null) {
    const income = await ensureCategory(session, INCOME_CATEGORY);
    if (income.error !== null) return income;
    category = income.value.id;
  }

  const { data, error } = await session.supabase.rpc("accept_friend_transfer", {
    p_id: id,
    p_amount: fromGrosze(amount),
    p_date: date,
    p_account: account.id,
    p_category: category,
    p_expense: expenseId,
    p_moment: moments[0] ?? null,
  });
  if (error) return fail(errorMessage(error, SAVE_ERRORS));
  if (!data) return fail(STALE);
  return done({
    state: "saved",
    message: `Przyjęto ${money(amount)}: ${account.name}`,
    note:
      (await correctBalances(session, corrections)) ??
      unchangedNote(outcomes, movement, today) ??
      (expenseId && (await costNote(session, expenseId))),
  });
}

/** „Odrzuć”: przelew albo prośbę. */
export async function declineTransfer(
  { supabase }: ServerSession,
  id: Id
): Promise<Outcome<string>> {
  const { data, error } = await supabase.rpc("decline_friend_transfer", { p_id: id });
  if (error) return fail(errorMessage(error));
  return data ? done("Odrzucono. Druga osoba to zobaczy.") : fail(STALE);
}

/** Cofa prośbę, potwierdza odmowę albo zostawia wpis po nieprzyjętym przelewie. */
export async function closeTransfer(session: ServerSession, id: Id): Promise<Outcome<string>> {
  const { error: missing, value: transfer } = await findTransfer(session, id);
  if (missing !== null) return fail(missing);
  const { data, error } = await session.supabase.rpc("close_friend_transfer", { p_id: id });
  if (error) return fail(errorMessage(error));
  if (!data) return fail(STALE);
  if (transfer.status === "prosba") return done("Cofnięto prośbę");
  return done(transfer.status === "odrzucony" ? "Wpis zostaje jako zwykły wydatek" : "Załatwione");
}

/**
 * Cofa mój nieprzyjęty przelew razem z wpisem. Wspólny wiersz usuwa trigger w bazie,
 * więc to samo robi usunięcie wpisu z listy, także w starej wersji.
 */
export async function withdrawTransfer(
  session: ServerSession,
  id: Id,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { error: missing, value: transfer } = await findTransfer(session, id);
  if (missing !== null) return fail(missing);
  if (!transfer.outgoing || !["wyslany", "odrzucony"].includes(transfer.status)) return fail(STALE);

  const { data, error } = await session.supabase
    .from("transactions")
    .select("id")
    .eq("user_id", session.user.id)
    .eq("friend_transfer_id", id)
    .maybeSingle();
  if (error) return fail(errorMessage(error));
  if (!data) {
    const closed = await closeTransfer(session, id);
    return closed.error === null
      ? done({ state: "saved", message: "Cofnięto przelew", note: null })
      : closed;
  }
  const removed = await removeEntry(session, data.id as Id, answer);
  return removed.error === null && removed.value.state === "saved"
    ? done({ ...removed.value, message: "Cofnięto przelew" })
    : removed;
}
