import "server-only";

import { findAccount } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import { settle, transferMovement, type BalanceAnswer } from "@/lib/balance-question";
import { toGrosze, type CategoryRef, type Id } from "@/lib/budget";
import { unchangedNote } from "@/lib/entry-message";
import { errorMessage } from "@/lib/errors";
import { money } from "@/lib/money";
import { fetchAllPages } from "@/lib/paging";
import { loadBalances } from "@/lib/server/accounts";
import { ensureCategory } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";
import type { TransferInput } from "@/lib/transfer-input";
import {
  shortage,
  shortageMessage,
  transferMessage,
  transferTitle,
  type Transfer,
} from "@/lib/transfers";

const TRANSFER_COLUMNS =
  "id, from_account_id, to_account_id, amount, date, description, created_at, from_moment, to_moment";

/** Kategoria nowej opłaty; potem można ją zmienić jak w każdym wpisie. */
const FEE_CATEGORY: CategoryRef = { name: "Rachunki", type: "wydatek" };

const NOT_FOUND = "Tego transferu już nie ma – mógł zostać usunięty w innej karcie.";
const ACCOUNT_GONE = "Wybrane konto już nie istnieje. Odśwież stronę i wybierz ponownie.";

type TransferData = Omit<Transfer, "fee">;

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

  const [list, fees] = await Promise.all([
    limit === undefined
      ? fetchAllPages<TransferData>((first, last) => query().range(first, last))
      : query()
          .limit(limit)
          .then(({ data, error }) => ({
            error: error ? errorMessage(error) : null,
            rows: (data ?? []) as TransferData[],
          })),
    loadFees(session),
  ]);
  const error = list.error ?? fees.error;
  if (error) return { error, transfers: [] };
  const feeOf = new Map(fees.rows.map((fee) => [fee.transfer_id, fee.amount]));
  return {
    error: null,
    transfers: list.rows.map((row) => ({ ...row, fee: feeOf.get(row.id) ?? null })),
  };
}

async function findTransfer(
  { supabase, user }: ServerSession,
  id: Id
): Promise<Outcome<Transfer>> {
  const [transfer, fee] = await Promise.all([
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
  ]);
  const error = transfer.error ?? fee.error;
  if (error) return fail(errorMessage(error));
  if (!transfer.data) return fail(NOT_FOUND);
  return done({
    ...(transfer.data as TransferData),
    fee: (fee.data?.amount as number | undefined) ?? null,
  });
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

/** `id === null` – nowy transfer. `confirmed` – zapisz, nawet gdy na koncie jest za mało. */
export async function saveTransfer(
  session: ServerSession,
  id: Id | null,
  input: TransferInput,
  { confirmed, answer }: { confirmed: boolean; answer: BalanceAnswer }
): Promise<Outcome<SaveResult>> {
  const [{ error, accounts }, previous] = await Promise.all([
    loadBalances(session),
    id === null ? done(null) : findTransfer(session, id),
  ]);
  if (error) return fail(error);
  if (previous.error !== null) return previous;

  const source = findAccount(accounts, input.from);
  if (!source || !findAccount(accounts, input.to)) return fail(ACCOUNT_GONE);

  const today = warsawToday();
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
    const title = transferTitle({ from_account_id: input.from, to_account_id: input.to }, accounts);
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
    const available = outcome ? shortage(outcome) : null;
    if (available !== null) {
      return done({ state: "short", message: shortageMessage(source, available) });
    }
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
  });
  if (saved.error) return fail(errorMessage(saved.error, { "23503": ACCOUNT_GONE }));
  if (saved.data === null) return fail(NOT_FOUND);
  return done({
    state: "saved",
    message: id === null ? transferMessage(input, accounts, outcomes) : "Zapisano zmiany",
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
  if (error) return fail(errorMessage(error));
  if (!data.length) return fail(NOT_FOUND);
  return done({
    state: "saved",
    message: "Usunięto transfer",
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}
