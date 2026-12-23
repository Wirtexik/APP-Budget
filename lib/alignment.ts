// Wyrównanie salda (czysta logika). Bank nie rozlicza wszystkiego od razu: zlecenie
// stałe z dziś zejdzie dopiero w południe, a przelew z piątku dojdzie w poniedziałek.
// Okno pokazuje więc ostatnie ruchy na koncie i pyta, czy wpisana kwota już je ma.

import type { Account, AccountWithBalance } from "@/lib/accounts";
import { entryMovement, transferMovement } from "@/lib/balance-question";
import { categoryOf, shiftDay, type Category, type Entry, type Id } from "@/lib/budget";
import { transferTitle, type Transfer } from "@/lib/transfers";

/** Tyle dni wstecz bank może jeszcze coś rozliczać; obejmuje weekend. */
const SETTLING_DAYS = 4;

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
 * starszych tylko zlecenia stałe i transfery. Zwykły zakup kartą obniża dostępne
 * środki od razu, więc wczorajsze zakupy tylko zaśmiecałyby listę.
 */
export function settlingItems(
  account: Account,
  {
    entries,
    transfers,
    categoryById,
    accounts,
    today,
  }: {
    entries: Entry[];
    transfers: Transfer[];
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
    const movement = entryMovement(entry, category?.type);
    if (!movement || !here(entry.account_id) || !recent(movement.date)) continue;
    if (movement.date !== today && entry.recurring_rule_id === null) continue;
    items.push({
      id: entry.id,
      title: entry.description?.trim() || (category?.name ?? "Bez opisu"),
      date: movement.date,
      amount: movement.changes[0].amount,
    });
  }
  for (const transfer of transfers) {
    const { date, changes } = transferMovement({
      ...transfer,
      from: transfer.from_account_id,
      to: transfer.to_account_id,
      // Opłata jest osobnym wpisem, już na liście wyżej.
      fee: null,
    });
    const change = changes.find(({ accountId }) => here(accountId));
    if (!change || !recent(date)) continue;
    items.push({ id: transfer.id, title: transferTitle(transfer, accounts), date, amount: change.amount });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

/** Suma tego, co dopiero zejdzie z konta albo na nie wpłynie. */
export const pendingTotal = (items: SettlingItem[], pending: ReadonlySet<Id>) =>
  items.reduce((sum, { id, amount }) => (pending.has(id) ? sum + amount : sum), 0);
