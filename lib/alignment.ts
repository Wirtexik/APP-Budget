// Wyrównanie salda (czysta logika). Bank nie rozlicza wszystkiego od razu: zlecenie
// stałe z dziś zejdzie dopiero w południe, a przelew z piątku, także od znajomego,
// dojdzie w poniedziałek.
// Okno pokazuje więc ostatnie ruchy na koncie i pyta, czy wpisana kwota już je ma.

import type { Account, AccountWithBalance } from "@/lib/accounts";
import {
  SETTLING_DAYS,
  entryMovement,
  refundMovement,
  transferMovement,
} from "@/lib/balance-question";
import { categoryOf, shiftDay, type Category, type Entry, type Id } from "@/lib/budget";
import { refundTitle, type RefundDetails } from "@/lib/refunds";
import { transferTitle, type Transfer } from "@/lib/transfers";

export const settlingSince = (today: string) => shiftDay(today, -SETTLING_DAYS);

export interface SettlingItem {
  id: Id;
  title: string;
  date: string;
  /** Zmiana salda tego konta w groszach, ze znakiem. */
  amount: number;
}

/** Konto w oknie wyrównania. */
export interface AccountToAlign extends AccountWithBalance {
  settling: SettlingItem[];
}

/**
 * Ruchy na koncie, których bank mógł jeszcze nie rozliczyć: wszystko z dziś, a ze
 * starszych tylko zlecenia stałe, transfery oraz przelewy i zwroty od znajomych. Zwykły
 * zakup kartą obniża dostępne środki od razu, więc wczorajsze zakupy tylko
 * zaśmiecałyby listę.
 */
export function settlingItems(
  account: Account,
  {
    entries,
    transfers,
    refunds,
    categoryById,
    accounts,
    today,
  }: {
    entries: Entry[];
    transfers: Transfer[];
    refunds: RefundDetails[];
    categoryById: Map<Id, Category>;
    accounts: Account[];
    today: string;
  }
): SettlingItem[] {
  const items: SettlingItem[] = [];
  const recent = (date: string) => date >= settlingSince(today) && date <= today;
  const here = (accountId: Id | null) =>
    accountId === null ? account.is_main : accountId === account.id;

  for (const entry of entries) {
    const category = categoryOf(entry, categoryById);
    const [change] = entryMovement(entry, category?.type);
    if (!change || !here(change.accountId) || !recent(change.date)) continue;
    const slow = entry.recurring_rule_id !== null || entry.friend_transfer_id !== null;
    if (change.date !== today && !slow) continue;
    items.push({
      id: entry.id,
      title: entry.description?.trim() || (category?.name ?? "Bez opisu"),
      date: change.date,
      amount: change.amount,
    });
  }
  for (const refund of refunds) {
    const [{ accountId, date, amount }] = refundMovement(refund);
    if (!here(accountId) || !recent(date)) continue;
    items.push({ id: refund.id, title: refundTitle(refund), date, amount });
  }
  for (const transfer of transfers) {
    const change = transferMovement({
      ...transfer,
      from: transfer.from_account_id,
      to: transfer.to_account_id,
      // Opłata jest osobnym wpisem, już na liście wyżej.
      fee: null,
    }).find(({ accountId }) => here(accountId));
    if (!change || !recent(change.date)) continue;
    items.push({
      id: transfer.id,
      title: transferTitle(transfer, accounts),
      date: change.date,
      amount: change.amount,
    });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

/** Suma tego, co dopiero zejdzie z konta albo na nie wpłynie. */
export const pendingTotal = (items: SettlingItem[], pending: ReadonlySet<Id>) =>
  items.reduce((sum, { id, amount }) => (pending.has(id) ? sum + amount : sum), 0);
