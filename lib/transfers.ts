// Transfery między własnymi kontami (czysta logika). Transfer nie jest wydatkiem
// ani przychodem; wydatkiem jest tylko jego opłata, zapisana jako zwykły wpis
// z `transfer_id`. Zapis: lib/server/transfers.ts.

import { findAccount, type Account } from "@/lib/accounts";
import type { AccountOutcome } from "@/lib/balance-question";
import { toGrosze, type Id } from "@/lib/budget";
import { money } from "@/lib/money";
import type { TransferInput } from "@/lib/transfer-input";

export interface Transfer {
  id: Id;
  from_account_id: Id;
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
}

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

/** „Konto główne → Revolut”. */
export const transferTitle = (
  { from_account_id, to_account_id }: Pick<Transfer, "from_account_id" | "to_account_id">,
  accounts: Account[]
) => `${accountName(accounts, from_account_id)} → ${accountName(accounts, to_account_id)}`;

/** Komunikat po dodaniu. */
export function transferMessage(
  input: TransferInput,
  accounts: Account[],
  outcomes: AccountOutcome[]
) {
  const title = transferTitle({ from_account_id: input.from, to_account_id: input.to }, accounts);
  const what = `Przelano ${money(toGrosze(input.amount))}: ${title}`;
  if (input.fee !== null) return `${what}, opłata ${money(toGrosze(input.fee))}`;
  // Suma się zmienia, gdy saldo jednego z kont już ten transfer uwzględniało.
  const difference = outcomes.reduce((sum, { account, balance }) => sum + balance - account.balance, 0);
  return difference === 0 ? `${what}. Suma na kontach bez zmian.` : what;
}

/**
 * Ile jest na koncie, gdy transfer zabiera więcej; null, gdy wystarczy. To tylko
 * ostrzeżenie: saldo w aplikacji bywa nieaktualne, a przelew w banku już się odbył.
 */
export const shortage = ({ account, balance, applied }: AccountOutcome): number | null =>
  // Zmiana, która nie pogarsza salda (np. sam opis), nie wymaga pytania.
  balance < 0 && balance < account.balance ? balance - applied : null;

export const shortageMessage = (account: Account, available: number) =>
  `Na koncie ${account.name} jest tylko ${money(available)}.`;
