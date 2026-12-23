// Czy saldo konta już coś uwzględnia (czysta logika).
//
// Saldo liczy się od dnia, w którym je ustawiono, a wpisy mają datę bez godziny.
// Wydatek z tego samego dnia mógł więc być przed ustawieniem salda (jest w nim już
// odjęty) albo po nim (trzeba go odjąć). Zgadywanie psułoby saldo po cichu, dlatego
// aplikacja wtedy pyta. Inne dni są pewne: wcześniejsze salda nie zmieniają,
// a późniejsze zawsze. Każdy nowy sposób zapisu musi przechodzić przez `settle`.

import type { AccountWithBalance } from "@/lib/accounts";
import { toGrosze, type CategoryType, type Entry, type Id } from "@/lib/budget";
import { isId } from "@/lib/entry-input";
import type { TransferInput } from "@/lib/transfer-input";

/** Wpis albo transfer jako zmiana sald. */
export interface Movement {
  date: string;
  /** Kwoty w groszach, ze znakiem; null = konto główne. Transfer zmienia dwa konta. */
  changes: { accountId: Id | null; amount: number }[];
}

/** null dla wpisu bez kategorii, bo ten nie zmienia salda. */
export function entryMovement(
  entry: Pick<Entry, "amount" | "date" | "account_id">,
  type: CategoryType | undefined
): Movement | null {
  if (!type) return null;
  const amount = (type === "przychod" ? 1 : -1) * toGrosze(entry.amount);
  return { date: entry.date.slice(0, 10), changes: [{ accountId: entry.account_id, amount }] };
}

/** Opłata schodzi z konta, z którego wychodzi transfer. */
export const transferMovement = ({
  from,
  to,
  amount,
  fee,
  date,
}: Pick<TransferInput, "from" | "to" | "amount" | "fee" | "date">): Movement => ({
  date: date.slice(0, 10),
  changes: [
    { accountId: from, amount: -toGrosze(amount) - toGrosze(fee ?? 0) },
    { accountId: to, amount: toGrosze(amount) },
  ],
});

export interface BalanceChoice {
  accountId: Id;
  account: string;
  /** Dzień, w którym ustawiono saldo. */
  since: string;
  /** Saldo po zapisie, gdy konto już to uwzględniało. */
  kept: number;
  /** Saldo po zapisie, gdy trzeba to dopiero doliczyć. */
  changed: number;
}

export interface BalanceQuestion {
  /** Przy nowym wpisie pytamy, kiedy był; przy zmianie i usunięciu, co z saldem. */
  kind: "new" | "change";
  /** „Kawa, −14,50 zł”. */
  subject: string;
  choices: BalanceChoice[];
}

/** Odpowiedź dla każdego konta z pytania. */
export type BalanceAnswer = Partial<Record<Id, "kept" | "changed">>;

export function parseBalanceAnswer(raw: unknown): BalanceAnswer {
  const answer: BalanceAnswer = {};
  if (typeof raw !== "object" || raw === null) return answer;
  for (const [id, value] of Object.entries(raw)) {
    if (isId(id) && (value === "kept" || value === "changed")) answer[id] = value;
  }
  return answer;
}

/** Konto ruszone przez zapis. */
export interface AccountOutcome {
  account: AccountWithBalance;
  /** Saldo po zapisie. */
  balance: number;
  /** Ile z tego dał nowy wpis albo transfer. */
  applied: number;
}

export interface BalanceCorrection {
  account: AccountWithBalance;
  /** O tyle trzeba przesunąć saldo początkowe, żeby dzisiejsze się zgadzało. */
  amount: number;
}

export interface Settlement {
  /** Konta, o które trzeba zapytać; puste, gdy wszystko wiadomo. */
  open: BalanceChoice[];
  outcomes: AccountOutcome[];
  corrections: BalanceCorrection[];
}

const amountOn = (movement: Movement | null, account: AccountWithBalance) =>
  (movement?.changes ?? []).reduce(
    (sum, { accountId, amount }) =>
      (accountId === null ? account.is_main : accountId === account.id) ? sum + amount : sum,
    0
  );

/**
 * Co zapis zrobi z saldami. `before` – wpis sprzed zmiany (null dla nowego),
 * `after` – po zmianie (null przy usuwaniu).
 */
export function settle({
  accounts,
  before,
  after,
  today,
  answer,
}: {
  accounts: AccountWithBalance[];
  before: Movement | null;
  after: Movement | null;
  today: string;
  answer: BalanceAnswer;
}): Settlement {
  const settlement: Settlement = { open: [], outcomes: [], corrections: [] };

  for (const account of accounts) {
    if (amountOn(before, account) === 0 && amountOn(after, account) === 0) continue;
    const since = account.opening_date;
    const counted = (movement: Movement | null) =>
      movement && movement.date >= since && movement.date <= today
        ? amountOn(movement, account)
        : 0;
    // Tylko dzień ustawienia salda jest niepewny.
    const unsure = (movement: Movement | null) =>
      movement?.date === since ? counted(movement) : 0;

    const changed = account.balance - counted(before) + counted(after);
    const kept = changed + unsure(before) - unsure(after);
    const keep = answer[account.id] === "kept";

    if (kept !== changed) {
      if (!answer[account.id]) {
        settlement.open.push({
          accountId: account.id,
          account: account.name,
          since,
          kept,
          changed,
        });
      }
      if (keep) settlement.corrections.push({ account, amount: kept - changed });
    }
    settlement.outcomes.push({
      account,
      balance: keep ? kept : changed,
      applied: counted(after) - (keep ? unsure(after) : 0),
    });
  }
  return settlement;
}
