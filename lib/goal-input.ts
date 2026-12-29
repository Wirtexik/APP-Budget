// Dane formularzy celu po stronie serwera (czysta logika).

import { AMOUNT_ERROR, parseAmount, type Id } from "@/lib/budget";
import { PIGGY_DEPOSIT } from "@/lib/categories";
import { isId } from "@/lib/entry-input";
import { normalizeText } from "@/lib/filters";
import { fail, fields, ok, text, type Parsed } from "@/lib/form-input";
import { isGoalIcon } from "@/lib/goal-style";
import type { Goal } from "@/lib/goals";
import { isDateKey } from "@/lib/history-query";

export const MAX_GOAL_NAME = 40;

export interface GoalFormValues {
  name: string;
  icon: string | null;
  /** Kwota do zebrania. */
  target: string;
  /** Puste = bez terminu. */
  deadline: string;
  accountId: Id | null;
  /** Ile było odłożone wcześniej; puste = nic. */
  opening: string;
}

/** Kwoty w złotych. */
export interface GoalInput {
  name: string;
  icon: string | null;
  target: number;
  deadline: string | null;
  accountId: Id;
  opening: number;
}

/** Skarbonka nie wymaga kwoty, a nazwę i miejsce ma stałe. */
export type PiggyInput = Pick<GoalInput, "deadline"> & { target: number | null };

// Stary cel może mieć termin, który już minął; nowego takiego nie przyjmujemy.
function parseDeadline(raw: unknown, today: string, previous: string | null): Parsed<string | null> {
  const deadline = text(raw);
  if (!deadline) return ok(null);
  if (!isDateKey(deadline)) return fail("Popraw termin.");
  return deadline > today || deadline === previous
    ? ok(deadline)
    : fail("Termin musi być w przyszłości.");
}

// Błędy w kolejności pól formularza. `previous` – cel przed zmianą; null = nowy.
export function parseGoalInput(raw: unknown, today: string, previous: Goal | null): Parsed<GoalInput> {
  const data = fields(raw);
  const name = text(data.name);
  if (!name) return fail("Podaj nazwę celu.");
  if (name.length > MAX_GOAL_NAME) return fail(`Nazwa może mieć najwyżej ${MAX_GOAL_NAME} znaków.`);
  if (normalizeText(name) === normalizeText(PIGGY_DEPOSIT.name)) {
    return fail("Tak nazywa się skarbonka z obecnej wersji aplikacji. Wybierz inną nazwę.");
  }

  if (!text(data.target)) return fail("Podaj, ile chcesz uzbierać.");
  const target = parseAmount(text(data.target));
  if (target === null) return fail(AMOUNT_ERROR);

  const deadline = parseDeadline(data.deadline, today, previous?.deadline ?? null);
  if (!deadline.ok) return deadline;
  if (!isId(data.accountId)) return fail("Wybierz konto, na którym leżą pieniądze.");

  const typed = text(data.opening);
  const opening = /^(0+([.,]0{0,2})?)?$/.test(typed) ? 0 : parseAmount(typed);
  if (opening === null) return fail("Popraw kwotę odłożoną wcześniej: najwyżej 2 miejsca po przecinku.");

  return ok({
    name,
    // Nieznana ikona nie jest powodem, żeby odrzucić cel.
    icon: isGoalIcon(data.icon) ? data.icon : null,
    target,
    deadline: deadline.value,
    accountId: data.accountId,
    opening,
  });
}

export function parsePiggyInput(raw: unknown, today: string, previous: Goal): Parsed<PiggyInput> {
  const data = fields(raw);
  const typed = text(data.target);
  const target = typed ? parseAmount(typed) : null;
  if (typed && target === null) return fail(AMOUNT_ERROR);
  const deadline = parseDeadline(data.deadline, today, previous.deadline);
  return deadline.ok ? ok({ target, deadline: deadline.value }) : deadline;
}

/** Wpłata na cel albo wypłata z niego. */
export interface MoveFormValues {
  goalId: Id | null;
  amount: string;
  /** Skąd wpłata albo dokąd wypłata; null = konto główne. */
  accountId: Id | null;
  date: string;
}

export interface MoveInput {
  goalId: Id;
  /** W złotych. */
  amount: number;
  accountId: Id | null;
  date: string;
  out: boolean;
}

// Data z przyszłości by myliła: pieniędzy jeszcze nie ma, a cel już by je pokazywał.
function parseDay(raw: unknown, today: string): Parsed<string> {
  const date = text(raw);
  if (!isDateKey(date)) return fail("Podaj datę.");
  return date > today ? fail("Data nie może być z przyszłości.") : ok(date);
}

export function parseMoveInput(raw: unknown, out: boolean, today: string): Parsed<MoveInput> {
  const data = fields(raw);
  const amount = parseAmount(text(data.amount));
  if (amount === null) return fail(AMOUNT_ERROR);
  if (!isId(data.goalId)) return fail("Wybierz cel.");
  const accountId = data.accountId ?? null;
  if (accountId !== null && !isId(accountId)) return fail("Wybierz konto.");
  const date = parseDay(data.date, today);
  return date.ok ? ok({ goalId: data.goalId, amount, accountId, date: date.value, out }) : date;
}

/** Zakończenie celu albo rozbicie skarbonki: cała zawartość wraca na konto. */
export interface PayoutFormValues {
  /** Kwota, którą widział użytkownik, w groszach. */
  amount: number;
  accountId: Id | null;
  date: string;
}

export function parsePayoutInput(raw: unknown, today: string): Parsed<PayoutFormValues> {
  const data = fields(raw);
  const { amount, accountId = null } = data;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 0) {
    return fail("Niepoprawna kwota.");
  }
  if (accountId !== null && !isId(accountId)) return fail("Wybierz konto.");
  const date = parseDay(data.date, today);
  return date.ok ? ok({ amount, accountId, date: date.value }) : date;
}
