// Konta (czysta logika): które konto ma wpis, co jest do wyboru i jak zmieniała
// się suma na kontach. Kwoty w groszach. Same salda liczy baza (`account_balances`
// w migracji 20261223120000_accounts_transfers.sql), pobiera je lib/server/accounts.ts.

import {
  categoryOf,
  paidAmount,
  plural,
  toGrosze,
  type Category,
  type Entry,
  type Id,
} from "@/lib/budget";
import type { Refund } from "@/lib/refunds";
import type { Transfer } from "@/lib/transfers";

export type AccountKind = "bank" | "oszczednosci" | "portfel" | "gotowka" | "inne";

export const ACCOUNT_KINDS: { value: AccountKind; label: string }[] = [
  { value: "bank", label: "Bank" },
  { value: "oszczednosci", label: "Oszczędności" },
  { value: "portfel", label: "Portfel" },
  { value: "gotowka", label: "Gotówka" },
  { value: "inne", label: "Inne" },
];

/** Podpis pod nazwą konta: „oszczędności”. */
export const kindLabel = (kind: AccountKind) =>
  (ACCOUNT_KINDS.find(({ value }) => value === kind)?.label ?? "").toLowerCase();

export interface Account {
  id: Id;
  name: string;
  kind: AccountKind;
  /** Klucze z lib/account-style.ts; null = wygląd domyślny dla rodzaju. */
  icon: string | null;
  color: string | null;
  /** Konto główne: zawsze jedno i zawsze widoczne. Należą do niego wpisy bez konta. */
  is_main: boolean;
  is_hidden: boolean;
  /** Dzień, w którym podano saldo. Wcześniejsze wpisy go nie zmieniają. */
  opening_date: string;
  /**
   * Chwila podania salda: w tym dniu decyduje ona, co jest już w saldzie. null = podano je
   * przed migracją 20261223220000, więc do wyrównania liczy się cały dzień.
   */
  opening_at: string | null;
  /** Wszystko z tego dnia było już wtedy wpisane, więc o późniejsze wpisy nie trzeba pytać. */
  opening_complete: boolean;
}

export interface AccountWithBalance extends Account {
  /** Dzisiejsze saldo w groszach, może być ujemne. */
  balance: number;
}

export const pluralAccounts = (n: number) => plural(n, "konto", "konta", "kont");

/** Konto o podanym id; null (tak jak we wpisie) to konto główne. */
export const findAccount = <T extends Account>(accounts: T[], id: Id | null) =>
  accounts.find((account) => (id === null ? account.is_main : account.id === id));

export const visibleAccounts = <T extends Account>(accounts: T[]) =>
  accounts.filter((account) => !account.is_hidden);

/** Konta do wyboru: widoczne oraz już wybrane, nawet gdy zostało schowane. */
export const accountChoices = <T extends Account>(accounts: T[], chosen: Id | null = null) =>
  accounts.filter((account) => !account.is_hidden || account.id === chosen);

/** „Masz razem”: bez kont schowanych. */
export const totalBalance = (accounts: AccountWithBalance[]) =>
  visibleAccounts(accounts).reduce((sum, { balance }) => sum + balance, 0);

/** Zmiana sumy na kontach. */
export interface TotalChange {
  date: string;
  /** Ze znakiem. */
  amount: number;
}

/** Tyle z wpisu wystarcza do sum. */
export type EntryFlow = Pick<
  Entry,
  "amount" | "refunded" | "date" | "category_id" | "account_id"
>;
type TransferFlow = Pick<Transfer, "amount" | "date" | "from_account_id" | "to_account_id">;
type RefundFlow = Pick<Refund, "amount" | "date" | "account_id">;

/** Czy konto o tym id jest wśród podanych; null (tak jak we wpisie) to konto główne. */
export function includesAccount(accounts: Account[]) {
  const ids = new Set<Id | null>(accounts.map(({ id }) => id));
  if (accounts.some(({ is_main }) => is_main)) ids.add(null);
  return (id: Id | null) => ids.has(id);
}

// Co zmieniało sumę na podanych kontach: ich wpisy i zwroty oraz transfery, których druga
// strona do nich nie należy. Transfer między nimi sumy nie rusza. Wydatek liczy się
// w całości, bo zwrot przychodzi później i nieraz na inne konto.
export function totalChanges(
  entries: EntryFlow[],
  transfers: TransferFlow[],
  refunds: RefundFlow[],
  categoryById: Map<Id, Category>,
  accounts: Account[]
): TotalChange[] {
  const counts = includesAccount(accounts);
  const changes: TotalChange[] = [];
  for (const entry of entries) {
    const type = categoryOf(entry, categoryById)?.type;
    if (!type || !counts(entry.account_id)) continue;
    const amount = paidAmount(entry);
    changes.push({ date: entry.date.slice(0, 10), amount: type === "przychod" ? amount : -amount });
  }
  for (const refund of refunds) {
    if (!counts(refund.account_id)) continue;
    changes.push({ date: refund.date.slice(0, 10), amount: toGrosze(refund.amount) });
  }
  for (const transfer of transfers) {
    const [from, to] = [counts(transfer.from_account_id), counts(transfer.to_account_id)];
    if (from === to) continue;
    const amount = toGrosze(transfer.amount);
    changes.push({ date: transfer.date.slice(0, 10), amount: to ? amount : -amount });
  }
  return changes;
}

// Suma na koniec podanych dni, liczona wstecz: dzisiejsza bez tego, co doszło
// później. Dzięki temu założenie konta albo wyrównanie salda nie wygląda na
// wykresie jak nagły zarobek; widać tylko prawdziwe wpływy i wydatki.
export const totalsOn = (days: string[], total: number, changes: TotalChange[]) =>
  days.map((day) =>
    changes.reduce((sum, { date, amount }) => (date > day ? sum - amount : sum), total)
  );
