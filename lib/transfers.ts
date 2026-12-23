// Transfery między własnymi kontami (czysta logika). Transfer nie jest wydatkiem
// ani przychodem; wydatkiem jest tylko jego opłata, zapisana jako zwykły wpis
// z `transfer_id`. Wpłata na cel i wypłata z niego to transfer z podpisanym celem
// (lib/goals.ts). Zapis: lib/server/transfers.ts.

import { findAccount, type Account, type AccountWithBalance } from "@/lib/accounts";
import type { AccountOutcome } from "@/lib/balance-question";
import { toGrosze, type Id } from "@/lib/budget";
import type { GoalRef } from "@/lib/goals";
import { money } from "@/lib/money";
import type { TransferInput } from "@/lib/transfer-input";

export interface Transfer {
  id: Id;
  from_account_id: Id;
  /** Przy wpłacie na cel może być tym samym kontem: pieniądze zostają na miejscu. */
  to_account_id: Id;
  /** W złotych, jak we wpisach. */
  amount: number;
  date: string;
  description: string | null;
  created_at: string;
  /** Ukryta chwila, jak we wpisie (lib/budget.ts), osobno dla każdego konta. */
  from_moment: string | null;
  to_moment: string | null;
  /** Kwota wpisu z opłatą; null, gdy opłaty nie było. */
  fee: number | null;
  /** Cel wpłaty albo wypłaty; null = zwykły transfer. */
  goal: GoalRef | null;
  /** Wypłata z celu; false = wpłata. */
  goal_out: boolean;
}

/** Wiersz tabeli `transfers`. */
export type TransferData = Omit<Transfer, "fee" | "goal"> & { goal_id: Id | null };

export const TRANSFER_COLUMNS =
  "id, from_account_id, to_account_id, amount, date, description, created_at, from_moment, to_moment, goal_id, goal_out";

export const toTransfer = (
  { goal_id, ...data }: TransferData,
  fee: number | null,
  goalById: Map<Id, GoalRef>
): Transfer => ({ ...data, fee, goal: goal_id === null ? null : (goalById.get(goal_id) ?? null) });

/** Transfer jako wiersz listy, obok wierszy wpisów (lib/history-rows.ts). */
export interface TransferRow {
  key: string;
  date: string;
  /** W groszach, zawsze dodatnia. */
  total: number;
  transfer: Transfer;
}

export const transferRow = (transfer: Transfer): TransferRow => ({
  key: transfer.id,
  date: transfer.date.slice(0, 10),
  total: toGrosze(transfer.amount),
  transfer,
});

const accountName = (accounts: Account[], id: Id) => findAccount(accounts, id)?.name ?? "?";

/** „Konto główne → Revolut”, a w obrębie jednego konta sama jego nazwa. */
export function transferRoute({ from, to }: Pick<TransferInput, "from" | "to">, accounts: Account[]) {
  const source = accountName(accounts, from);
  return from === to ? source : `${source} → ${accountName(accounts, to)}`;
}

export const routeOf = (transfer: Transfer, accounts: Account[]) =>
  transferRoute({ from: transfer.from_account_id, to: transfer.to_account_id }, accounts);

/** Nazwa na listach: „Konto główne → Revolut”, „Wpłata na cel: Wakacje”. */
export const transferTitle = (transfer: Transfer, accounts: Account[]) =>
  transfer.goal
    ? `${transfer.goal_out ? "Wypłata z celu" : "Wpłata na cel"}: ${transfer.goal.name}`
    : routeOf(transfer, accounts);

/** Komunikat po dodaniu. */
export function transferMessage(
  input: TransferInput,
  accounts: Account[],
  outcomes: AccountOutcome[]
) {
  const title = transferRoute(input, accounts);
  const what = `Przelano ${money(toGrosze(input.amount))}: ${title}`;
  if (input.fee !== null) return `${what}, opłata ${money(toGrosze(input.fee))}`;
  // Suma się zmienia, gdy saldo jednego z kont już ten transfer uwzględniało.
  const difference = outcomes.reduce((sum, { account, balance }) => sum + balance - account.balance, 0);
  return difference === 0 ? `${what}. Suma na kontach bez zmian.` : what;
}

/** Konto, z którego zapis zabiera pieniądze. */
export interface Funds {
  /** Z saldem sprzed zapisu. */
  account: AccountWithBalance;
  /** Saldo po zapisie. */
  balance: number;
  /** Ile leży tam odłożone na cele: przed zapisem i po nim. */
  reserved: { before: number; after: number };
  /** Ile ten zapis bierze z wolnych pieniędzy. */
  taken: number;
}

/**
 * Ostrzeżenie, gdy na koncie nie ma tylu wolnych pieniędzy; null, gdy wystarczy. Można je
 * pominąć: saldo w aplikacji bywa nieaktualne, a przelew w banku już się odbył.
 */
export function shortageMessage({ account, balance, reserved, taken }: Funds): string | null {
  const free = balance - reserved.after;
  // Zmiana, która niczego nie pogarsza (np. sam opis), nie wymaga pytania.
  if (free >= 0 || free >= account.balance - reserved.before) return null;
  const available = free + taken;
  if (reserved.before <= 0) return `Na koncie ${account.name} jest tylko ${money(available)}.`;
  return available > 0
    ? `Na koncie ${account.name} wolne jest tylko ${money(available)}, reszta jest odłożona na cele.`
    : `Na koncie ${account.name} nie ma wolnych pieniędzy: wszystkie są odłożone na cele.`;
}
