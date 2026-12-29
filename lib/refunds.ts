// Zwroty (czysta logika): pieniądze, które wróciły za konkretny wydatek. Zwrot nie jest
// przychodem, tylko obniża koszt wydatku; robi to trigger w bazie (migracja
// 20261223180000_friends_refunds.sql). Zapis: lib/server/refunds.ts.

import { categoryOf, toGrosze, type Category, type Entry, type Id } from "@/lib/budget";
import { PIGGY_DEPOSIT, sameCategory } from "@/lib/categories";
import { matchesQuery, normalizeText } from "@/lib/filters";

export interface Refund {
  id: Id;
  expense_id: Id;
  /** Konto, na które wpłynął; często inne niż to, z którego zapłacono. */
  account_id: Id;
  /** W złotych, jak we wpisach. */
  amount: number;
  date: string;
  friend_transfer_id: Id | null;
  created_at: string;
  /** Ukryta chwila, jak we wpisie (lib/budget.ts). */
  moment: string | null;
}

/** Zwrot razem z tym, za co jest i od kogo; dopisuje serwer. */
export interface RefundDetails extends Refund {
  /** Opis wydatku albo nazwa jego kategorii. */
  expense: string;
  /** Nazwa znajomego; null, gdy jego konta już nie ma. */
  friend: string | null;
}

/** „Zwrot: Kolacja”. */
export const refundTitle = ({ expense }: Pick<RefundDetails, "expense">) => `Zwrot: ${expense}`;

/** Zwrot jako wiersz listy, obok wpisów i transferów (lib/history-rows.ts). */
export interface RefundRow {
  key: string;
  date: string;
  /** W groszach, zawsze dodatnia. */
  total: number;
  refund: RefundDetails;
}

export const refundRow = (refund: RefundDetails): RefundRow => ({
  key: refund.id,
  date: refund.date.slice(0, 10),
  total: toGrosze(refund.amount),
  refund,
});

/** Wydatek, który zwrot może obniżyć. */
export interface RefundableExpense {
  id: Id;
  title: string;
  date: string;
  category: Category;
  /** Ile kosztuje teraz, w groszach; zwrot nie może być większy. */
  cost: number;
}

export interface RefundOffer {
  expenses: RefundableExpense[];
  /** Jedyny wydatek o tytule i dniu podanym w prośbie; null, gdy trzeba wybrać samemu. */
  matched: Id | null;
}

/** Tyle wydatków pokazuje okno; resztę znajduje wyszukiwanie. */
const OFFERED = 6;

/**
 * Wydatki, których może dotyczyć zwrot: najpierw o tym samym tytule, dalej od
 * najnowszych (tak przychodzą `entries`). Bez opłat za transfer, bo ich kwotę ustala
 * transfer, i bez skarbonki, bo to odłożone pieniądze, a nie zakup.
 */
export function offerExpenses(
  entries: Entry[],
  categoryById: Map<Id, Category>,
  wanted: { amount: number; title: string; expenseDate: string | null },
  query = ""
): RefundOffer {
  const possible = entries.flatMap((entry): RefundableExpense[] => {
    const category = categoryOf(entry, categoryById);
    const cost = toGrosze(entry.amount);
    if (category?.type !== "wydatek" || sameCategory(category, PIGGY_DEPOSIT)) return [];
    if (entry.transfer_id !== null || cost < wanted.amount) return [];
    const title = entry.description?.trim() || category.name.trim();
    return [{ id: entry.id, title, date: entry.date.slice(0, 10), category, cost }];
  });

  const key = normalizeText(wanted.title);
  const sameTitle = (e: RefundableExpense) => normalizeText(e.title) === key;
  const exact = possible.filter((e) => sameTitle(e) && e.date === wanted.expenseDate);
  const rank = (e: RefundableExpense) => (exact.includes(e) ? 0 : sameTitle(e) ? 1 : 2);
  const found = query.trim()
    ? possible.filter(({ title, category }) => matchesQuery(`${title} ${category.name}`, query))
    : possible.sort((a, b) => rank(a) - rank(b));
  return {
    expenses: found.slice(0, OFFERED),
    // Przy dwóch takich samych wydatkach wybiera użytkownik.
    matched: exact.length === 1 ? exact[0].id : null,
  };
}
