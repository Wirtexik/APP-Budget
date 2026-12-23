import "server-only";

import { findAccount } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import { entryMovement, settle, transferMovement, type BalanceAnswer } from "@/lib/balance-question";
import { fromGrosze, toGrosze, type Id } from "@/lib/budget";
import { PIGGY_BREAK, PIGGY_DEPOSIT, defaultValue } from "@/lib/categories";
import { unchangedNote } from "@/lib/entry-message";
import { errorMessage } from "@/lib/errors";
import type { MoveInput, PayoutFormValues } from "@/lib/goal-input";
import { money } from "@/lib/money";
import { loadAccounts, loadBalances } from "@/lib/server/accounts";
import { ensureCategory } from "@/lib/server/categories";
import { addEntry } from "@/lib/server/entries";
import { GOAL_ERRORS, loadGoals } from "@/lib/server/goals";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { saveTransfer, type SaveTransferOptions } from "@/lib/server/transfers";
import { warsawToday } from "@/lib/today";
import { shortageMessage } from "@/lib/transfers";

// Wpłaty na cele, wypłaty, zakończenie celu i rozbicie skarbonki. Wszystkie zmieniają salda,
// więc przechodzą przez `settle` (lib/balance-question.ts).

const GOAL_GONE = "Tego celu już nie ma. Odśwież stronę.";
const ACCOUNT_GONE = "Wybrane konto już nie istnieje. Odśwież stronę i wybierz ponownie.";
const CHANGED = "W tym czasie kwota zmieniła się w innej karcie. Odśwież stronę i spróbuj jeszcze raz.";

type Options = Pick<SaveTransferOptions, "confirmed" | "answer">;

/** `id === null` – nowa wpłata albo wypłata. */
export async function saveMove(
  session: ServerSession,
  id: Id | null,
  { goalId, amount, accountId, date, out }: MoveInput,
  { confirmed, answer }: Options
): Promise<Outcome<SaveResult>> {
  const known = await loadGoals(session, warsawToday());
  if (known.error) return fail(known.error);
  const goal = known.goals.find((g) => g.id === goalId);
  if (!goal) return fail(GOAL_GONE);

  // Do skarbonki wrzuca się tak jak w starej wersji, żeby obie widziały tę samą kwotę.
  if (goal.is_piggy) {
    if (id !== null || out) return fail("Ze skarbonki wypłaca się tylko przez rozbicie.");
    const categoryValue = defaultValue(PIGGY_DEPOSIT);
    return addEntry(
      session,
      { amount, type: "wydatek", categoryValue, accountId, date, description: null },
      answer
    );
  }

  const previous = known.moves.find((move) => move.id === id);
  if (id !== null && !previous) return fail("Tej wpłaty już nie ma. Odśwież stronę.");
  const same = previous?.goal?.id === goal.id ? previous : undefined;
  if (goal.closed_on !== null && !same) return fail(`Cel ${goal.name} jest już zakończony.`);

  const { error, accounts } = await loadAccounts(session);
  if (error) return fail(error);
  const account = findAccount(accounts, accountId);
  // Cel mógł w tym czasie zmienić konto; poprawiana wpłata zostaje tam, gdzie trafiła.
  const place = same ? (same.goal_out ? same.from_account_id : same.to_account_id) : goal.account_id;
  if (!account || !place) return fail(ACCOUNT_GONE);

  if (out) {
    const available = goal.saved + (same?.goal_out ? toGrosze(same.amount) : 0);
    if (toGrosze(amount) > available) {
      return fail(`W celu ${goal.name} jest tylko ${money(available)}.`);
    }
  }
  return saveTransfer(
    session,
    id,
    {
      from: out ? place : account.id,
      to: out ? account.id : place,
      amount,
      date,
      fee: null,
      description: previous?.description ?? null,
      goal: { id: goal.id, out },
    },
    { confirmed, answer, known }
  );
}

/** Wypłaca całą zawartość na wybrane konto i zamyka cel; baza robi oba zapisy razem. */
export async function closeGoal(
  session: ServerSession,
  id: Id,
  { amount, accountId, date }: PayoutFormValues,
  { confirmed, answer }: Options
): Promise<Outcome<SaveResult>> {
  const today = warsawToday();
  const [{ error: goalsError, goals }, { error, accounts }] = await Promise.all([
    loadGoals(session, today),
    loadBalances(session),
  ]);
  const unavailable = goalsError ?? error;
  if (unavailable) return fail(unavailable);
  const goal = goals.find((g) => g.id === id);
  if (!goal?.account_id) return fail(GOAL_GONE);
  if (goal.saved !== amount) return fail(CHANGED);

  const source = findAccount(accounts, goal.account_id);
  const target = findAccount(accounts, accountId);
  if (!source || !target) return fail(ACCOUNT_GONE);
  const movement = {
    before: [],
    after: transferMovement({
      from: source.id,
      to: target.id,
      amount: fromGrosze(amount),
      fee: null,
      date,
    }),
  };
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const subject = `Zakończenie celu ${goal.name}, ${money(amount)}`;
    return done({ state: "question", question: { kind: "entry", subject, choices: open } });
  }
  if (!confirmed) {
    const outcome = outcomes.find(({ account }) => account.id === source.id);
    const message = shortageMessage({
      account: source,
      balance: outcome?.balance ?? source.balance,
      reserved: { before: 0, after: 0 },
      taken: -(outcome?.applied ?? 0),
    });
    if (message) return done({ state: "short", message });
  }

  const closed = await session.supabase.rpc("close_goal", {
    p_id: id,
    p_amount: fromGrosze(amount),
    p_to: target.id,
    p_date: date,
    p_from_moment: moments[0] ?? null,
    p_to_moment: moments[1] ?? null,
  });
  if (closed.error) return fail(errorMessage(closed.error, GOAL_ERRORS));
  if (closed.data !== true) return fail(CHANGED);
  return done({
    state: "saved",
    message:
      amount === 0
        ? `Zakończono cel ${goal.name}`
        : `Zakończono cel ${goal.name}. ${money(amount)} jest znów do wydania na koncie ${target.name}.`,
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}

/** Rozbicie skarbonki: ten sam wpis, który zapisuje stara wersja, z dzisiejszą datą. */
export async function breakPiggy(
  session: ServerSession,
  { amount, accountId }: Pick<PayoutFormValues, "amount" | "accountId">,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const today = warsawToday();
  const [{ error: goalsError, piggy }, { error, accounts }] = await Promise.all([
    loadGoals(session, today),
    loadBalances(session),
  ]);
  const unavailable = goalsError ?? error;
  if (unavailable) return fail(unavailable);
  if (toGrosze(piggy?.current.amount ?? 0) !== amount) return fail(CHANGED);
  if (amount === 0) return fail("Skarbonka jest pusta.");
  const account = findAccount(accounts, accountId);
  if (!account) return fail(ACCOUNT_GONE);

  const entry = { amount: fromGrosze(amount), date: today, account_id: account.id };
  const movement = { before: [], after: entryMovement({ ...entry, refunded: 0 }, PIGGY_BREAK.type) };
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const subject = `Rozbicie skarbonki, ${money(amount)}`;
    return done({ state: "question", question: { kind: "entry", subject, choices: open } });
  }

  const category = await ensureCategory(session, PIGGY_BREAK);
  if (category.error !== null) return category;
  const saved = await session.supabase.from("transactions").insert({
    ...entry,
    user_id: session.user.id,
    category_id: category.value.id,
    description: null,
    moment: moments[0] ?? null,
  });
  if (saved.error) return fail(errorMessage(saved.error));
  return done({
    state: "saved",
    message: `Rozbito skarbonkę: ${money(amount)} trafia na konto ${account.name}`,
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}
