import "server-only";

import type { SaveResult } from "@/lib/action-result";
import { refundMovement, settle, type BalanceAnswer } from "@/lib/balance-question";
import { categoryOf, toGrosze, type Entry, type Id } from "@/lib/budget";
import { unchangedNote } from "@/lib/entry-message";
import { errorMessage } from "@/lib/errors";
import { money } from "@/lib/money";
import { fetchAllPages, fetchByIds } from "@/lib/paging";
import { refundTitle, type Refund, type RefundDetails } from "@/lib/refunds";
import { loadBalances } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { loadFriendLinks } from "@/lib/server/friend-links";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import type { TransferRange } from "@/lib/server/transfers";
import { warsawToday } from "@/lib/today";

const REFUND_COLUMNS =
  "id, expense_id, account_id, amount, date, friend_transfer_id, created_at, moment";

const NOT_FOUND = "Tego zwrotu już nie ma – mógł zostać cofnięty w innej karcie.";

export interface RefundsResult {
  error: string | null;
  refunds: RefundDetails[];
}

// Dopisuje do zwrotów, za co są i od kogo.
async function describe(session: ServerSession, refunds: Refund[]): Promise<RefundsResult> {
  if (refunds.length === 0) return { error: null, refunds: [] };
  const { supabase, user } = session;
  const [known, expenses, friends] = await Promise.all([
    loadCategories(session),
    fetchByIds<Pick<Entry, "id" | "description" | "category_id">>(
      refunds.map((refund) => refund.expense_id),
      (part) =>
        supabase
          .from("transactions")
          .select("id, description, category_id")
          .eq("user_id", user.id)
          .in("id", part)
    ),
    loadFriendLinks(
      session,
      refunds.map((refund) => refund.friend_transfer_id)
    ),
  ]);
  const error = known.error ?? expenses.error ?? friends.error;
  if (error) return { error, refunds: [] };

  const categoryById = new Map(known.categories.map((c) => [c.id, c]));
  const titleOf = new Map(
    expenses.rows.map((expense) => [
      expense.id,
      expense.description?.trim() || (categoryOf(expense, categoryById)?.name ?? "Bez opisu"),
    ])
  );
  return {
    error: null,
    refunds: refunds.map((refund) => ({
      ...refund,
      expense: titleOf.get(refund.expense_id) ?? "Bez opisu",
      friend:
        (refund.friend_transfer_id && friends.links.get(refund.friend_transfer_id)?.friend) || null,
    })),
  };
}

/** Same kwoty, daty i konta, od najnowszych. */
export const loadRefundFlows = (
  { supabase, user }: ServerSession,
  { from, to, before, accountId }: TransferRange
) =>
  fetchAllPages<Refund>((first, last) => {
    let query = supabase.from("refunds").select(REFUND_COLUMNS).eq("user_id", user.id);
    if (from) query = query.gte("date", from);
    if (to) query = query.lte("date", to);
    if (before) query = query.lt("date", before);
    if (accountId) query = query.eq("account_id", accountId);
    return query
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(first, last);
  });

/** Zwroty od najnowszych, razem z tym, za co są i od kogo. */
export async function loadRefunds(
  session: ServerSession,
  range: TransferRange = {}
): Promise<RefundsResult> {
  const { error, rows } = await loadRefundFlows(session, range);
  return error ? { error, refunds: [] } : describe(session, rows);
}

/** Zwroty, które obniżyły podany wydatek; usunięcie wydatku cofa je wszystkie. */
export async function refundsOf(
  { supabase, user }: ServerSession,
  expenseId: Id
): Promise<Outcome<Refund[]>> {
  const { data, error } = await supabase
    .from("refunds")
    .select(REFUND_COLUMNS)
    .eq("user_id", user.id)
    .eq("expense_id", expenseId);
  return error ? fail(errorMessage(error)) : done((data ?? []) as Refund[]);
}

/** Cofa przyjęcie: wydatek znów kosztuje więcej, a przelew czeka na decyzję. */
export async function removeRefund(
  session: ServerSession,
  id: Id,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { supabase, user } = session;
  const [balances, found] = await Promise.all([
    loadBalances(session),
    supabase.from("refunds").select(REFUND_COLUMNS).eq("id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (balances.error) return fail(balances.error);
  if (found.error) return fail(errorMessage(found.error));
  if (!found.data) return fail(NOT_FOUND);
  const described = await describe(session, [found.data as Refund]);
  if (described.error) return fail(described.error);
  const [refund] = described.refunds;

  const today = warsawToday();
  const movement = { before: refundMovement(refund), after: [] };
  const { accounts } = balances;
  const { open, outcomes, corrections } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const subject = `${refundTitle(refund)}, ${money(toGrosze(refund.amount))}`;
    return done({ state: "question", question: { kind: "entry", subject, choices: open } });
  }

  // Resztę robią triggery w bazie: przywracają koszt wydatku i stan przelewu.
  const { data, error } = await supabase
    .from("refunds")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error));
  if (!data.length) return fail(NOT_FOUND);
  return done({
    state: "saved",
    message: `Cofnięto zwrot ${money(toGrosze(refund.amount))}`,
    note:
      (await correctBalances(session, corrections)) ??
      unchangedNote(outcomes, movement, today) ??
      (refund.friend_transfer_id ? "Przelew znów czeka na Twoją decyzję." : null),
  });
}
