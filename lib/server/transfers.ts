import "server-only";

import { findAccount } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import { settle, transferMovement, type BalanceAnswer } from "@/lib/balance-question";
import { toGrosze, type CategoryRef, type Id } from "@/lib/budget";
import { unchangedNote } from "@/lib/entry-message";
import { errorMessage } from "@/lib/errors";
import { goalsAfter, moveMessage, reservedOn } from "@/lib/goals";
import { money } from "@/lib/money";
import { fetchAllPages } from "@/lib/paging";
import { loadBalances } from "@/lib/server/accounts";
import { ensureCategory } from "@/lib/server/categories";
import { GOAL_ERRORS, loadGoalRefs, loadGoals, type GoalsResult } from "@/lib/server/goals";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";
import type { TransferInput } from "@/lib/transfer-input";
import {
  TRANSFER_COLUMNS,
  shortageMessage,
  toTransfer,
  transferMessage,
  transferRoute,
  transferTitle,
  type Transfer,
  type TransferData,
} from "@/lib/transfers";

/** Kategoria nowej opłaty; potem można ją zmienić jak w każdym wpisie. */
const FEE_CATEGORY: CategoryRef = { name: "Rachunki", type: "wydatek" };

const NOT_FOUND = "Tego transferu już nie ma – mógł zostać usunięty w innej karcie.";
const ACCOUNT_GONE = "Wybrane konto już nie istnieje. Odśwież stronę i wybierz ponownie.";
const GOAL_GONE = "Tego celu już nie ma. Odśwież stronę i wybierz ponownie.";

export interface TransferRange {
  /** Oba końce włącznie. */
  from?: string | null;
  to?: string | null;
  /** Wyłącznie. */
  before?: string | null;
  /** Transfery z tego konta albo na nie; sprawdzone uuid. */
  accountId?: Id | null;
}

export interface TransfersResult {
  error: string | null;
  transfers: Transfer[];
}

// Opłaty to wpisy z `transfer_id`. Bierzemy wszystkie, bez zakresu dat: datę
// opłaty można zmienić osobno, a formularz bez niej skasowałby opłatę przy zapisie.
const loadFees = ({ supabase, user }: ServerSession) =>
  fetchAllPages<{ transfer_id: Id; amount: number }>((from, to) =>
    supabase
      .from("transactions")
      .select("transfer_id, amount")
      .eq("user_id", user.id)
      .not("transfer_id", "is", null)
      .order("id")
      .range(from, to)
  );

/** Transfery od najnowszych; `limit` – tylko tyle ostatnich. */
export async function loadTransfers(
  session: ServerSession,
  { from, to, before, accountId }: TransferRange = {},
  limit?: number
): Promise<TransfersResult> {
  const { supabase, user } = session;
  const query = () => {
    let rows = supabase.from("transfers").select(TRANSFER_COLUMNS).eq("user_id", user.id);
    if (from) rows = rows.gte("date", from);
    if (to) rows = rows.lte("date", to);
    if (before) rows = rows.lt("date", before);
    if (accountId) {
      rows = rows.or(`from_account_id.eq.${accountId},to_account_id.eq.${accountId}`);
    }
    return rows
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  };

  const [list, fees, goals] = await Promise.all([
    limit === undefined
      ? fetchAllPages<TransferData>((first, last) => query().range(first, last))
      : query()
          .limit(limit)
          .then(({ data, error }) => ({
            error: error ? errorMessage(error) : null,
            rows: (data ?? []) as TransferData[],
          })),
    loadFees(session),
    loadGoalRefs(session),
  ]);
  const error = list.error ?? fees.error;
  if (error) return { error, transfers: [] };
  if (goals.error !== null) return { error: goals.error, transfers: [] };
  const feeOf = new Map(fees.rows.map((fee) => [fee.transfer_id, fee.amount]));
  return {
    error: null,
    transfers: list.rows.map((row) => toTransfer(row, feeOf.get(row.id) ?? null, goals.value)),
  };
}

async function findTransfer(session: ServerSession, id: Id): Promise<Outcome<Transfer>> {
  const { supabase, user } = session;
  const [transfer, fee, goals] = await Promise.all([
    supabase
      .from("transfers")
      .select(TRANSFER_COLUMNS)
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("transactions")
      .select("amount")
      .eq("transfer_id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    loadGoalRefs(session),
  ]);
  const error = transfer.error ?? fee.error;
  if (error) return fail(errorMessage(error));
  if (goals.error !== null) return goals;
  if (!transfer.data) return fail(NOT_FOUND);
  const paid = (fee.data?.amount as number | undefined) ?? null;
  return done(toTransfer(transfer.data as TransferData, paid, goals.value));
}

const movementOf = (transfer: Transfer) =>
  transferMovement({
    ...transfer,
    from: transfer.from_account_id,
    to: transfer.to_account_id,
    fromMoment: transfer.from_moment ?? transfer.created_at,
    toMoment: transfer.to_moment ?? transfer.created_at,
  });

/** „Konto główne → Revolut, 300,00 zł” – o czym mówi pytanie o saldo. */
const subjectOf = (title: string, amount: number) => `${title}, ${money(toGrosze(amount))}`;

export interface SaveTransferOptions {
  /** Zapisz, nawet gdy na koncie jest za mało. */
  confirmed: boolean;
  answer: BalanceAnswer;
  /** Cele, jeśli wołający już je pobrał. */
  known?: GoalsResult;
}

/** `id === null` – nowy transfer. Z `input.goal` to wpłata na cel albo wypłata z niego. */
export async function saveTransfer(
  session: ServerSession,
  id: Id | null,
  input: TransferInput,
  { confirmed, answer, known }: SaveTransferOptions
): Promise<Outcome<SaveResult>> {
  const today = warsawToday();
  const [{ error, accounts }, previous, { error: goalsError, goals }] = await Promise.all([
    loadBalances(session),
    id === null ? done(null) : findTransfer(session, id),
    known ?? loadGoals(session, today),
  ]);
  const unavailable = error ?? goalsError;
  if (unavailable) return fail(unavailable);
  if (previous.error !== null) return previous;

  const source = findAccount(accounts, input.from);
  if (!source || !findAccount(accounts, input.to)) return fail(ACCOUNT_GONE);
  const later = goalsAfter(goals, previous.value, input);
  const goal = later.find((g) => g.id === input.goal?.id);
  if (input.goal && !goal) return fail(GOAL_GONE);
  // Zwykły formularz transferu nie zna celów i odpiąłby od niego wpłatę.
  if (previous.value?.goal && !goal) return fail("To wpłata na cel. Otwórz ją z listy i popraw w jej oknie.");

  const movement = {
    before: previous.value ? movementOf(previous.value) : [],
    after: transferMovement(input),
  };
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const title = goal ? `Cel ${goal.name}` : transferRoute(input, accounts);
    return done({
      state: "question",
      question: {
        kind: "entry",
        subject: subjectOf(title, input.amount),
        choices: open,
      },
    });
  }

  if (!confirmed) {
    const outcome = outcomes.find(({ account }) => account.id === source.id);
    // Wypłata bierze pieniądze celu, więc nie sięga do wolnych.
    const own = input.goal?.out === true;
    const message = shortageMessage({
      account: source,
      balance: outcome?.balance ?? source.balance,
      reserved: own
        ? { before: 0, after: 0 }
        : { before: reservedOn(goals, source.id), after: reservedOn(later, source.id) },
      // Odłożenie na tym samym koncie nie rusza salda, ale zabiera wolne pieniądze.
      taken: input.from === input.to ? toGrosze(input.amount) : -(outcome?.applied ?? 0),
    });
    if (message) return done({ state: "short", message });
  }

  let feeCategory: Id | null = null;
  if (input.fee !== null) {
    const category = await ensureCategory(session, FEE_CATEGORY);
    if (category.error !== null) return category;
    feeCategory = category.value.id;
  }

  // Transfer i opłata zapisują się razem albo wcale.
  const saved = await session.supabase.rpc("save_transfer", {
    p_id: id,
    p_from: input.from,
    p_to: input.to,
    p_amount: input.amount,
    p_date: input.date,
    p_description: input.description,
    p_fee: input.fee,
    p_fee_category: feeCategory,
    p_from_moment: moments[0] ?? null,
    p_to_moment: moments[1] ?? null,
    p_goal: input.goal?.id ?? null,
    p_goal_out: input.goal?.out ?? false,
  });
  if (saved.error) return fail(errorMessage(saved.error, GOAL_ERRORS));
  if (saved.data === null) return fail(NOT_FOUND);
  return done({
    state: "saved",
    message:
      id !== null
        ? "Zapisano zmiany"
        : goal
          ? moveMessage(goal, input.goal?.out === true)
          : transferMessage(input, accounts, outcomes),
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}

/** Razem z opłatą (klucz obcy z ON DELETE CASCADE). */
export async function removeTransfer(
  session: ServerSession,
  id: Id,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { supabase, user } = session;
  const [{ error: unavailable, accounts }, current] = await Promise.all([
    loadBalances(session),
    findTransfer(session, id),
  ]);
  if (unavailable) return fail(unavailable);
  if (current.error !== null) return current;

  const today = warsawToday();
  const movement = { before: movementOf(current.value), after: [] };
  const { open, outcomes, corrections } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const subject = subjectOf(transferTitle(current.value, accounts), current.value.amount);
    return done({ state: "question", question: { kind: "entry", subject, choices: open } });
  }

  const { data, error } = await supabase
    .from("transfers")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error, GOAL_ERRORS));
  if (!data.length) return fail(NOT_FOUND);
  const { goal, goal_out } = current.value;
  return done({
    state: "saved",
    message: goal ? (goal_out ? "Usunięto wypłatę z celu" : "Usunięto wpłatę na cel") : "Usunięto transfer",
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}
