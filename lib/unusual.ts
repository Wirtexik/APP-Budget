// Nietypowe wydatki (czysta logika): dużo większe niż zwykle. Najpierw porównujemy z takimi
// samymi wpisami („Prąd”: poprzednio 168 zł), potem z całą kategorią, a gdy i ona jest nowa, ze
// wszystkimi zakupami. Stałe płatności się nie liczą, bo ich kwotę ustala użytkownik. Kwoty
// w groszach.
//
// Progi są dobrane na symulacji losowych budżetów: od drugiego miesiąca wykrywają ponad 85%
// kwot zawyżonych dwu–czterokrotnie, a niepotrzebnie wskazują jeden wpis na kilka miesięcy.

import { median, withoutRules } from "@/lib/analytics";
import { categoryOf, shiftDay, toGrosze, type Category, type Entry, type Id } from "@/lib/budget";
import { daysBetween } from "@/lib/dashboard";
import { normalizeText } from "@/lib/filters";

export interface UnusualExpense {
  entry: Entry;
  category: Category;
  /**
   * Z czym porównano: `last` – z poprzednim takim wydatkiem, `same` – ze zwykłą kwotą takich
   * samych, `category` – ze zwykłą kwotą w tej kategorii, `any` – ze zwykłym zakupem.
   */
  basis: "last" | "same" | "category" | "any";
  typical: number;
}

/** Porównujemy z wydatkami z tylu dni wstecz. */
export const HISTORY_DAYS = 365;
/** Różnica mniejsza niż 30 zł nikogo nie obchodzi, nawet gdy kawa była dwa razy droższa. */
const MIN_EXCESS = 30_00;

const SAME_FACTOR = 1.3;
/** Od tylu takich samych wydatków wiadomo, jaka kwota jest zwykła. */
const SAME_COUNT = 3;
/** Ile razy różnica musi być większa od zwykłych wahań kwoty. */
const SPREAD_FACTOR = 5;
/** Rzadki wydatek, np. rachunek co miesiąc, wystarczy porównać z poprzednim. */
const RARE_DAYS = 20;

const CATEGORY_FACTOR = 3;
const CATEGORY_COUNT = 10;
/** Taka część wydatków w kategorii musi być mniejsza. */
const CATEGORY_TOP = 0.95;

const ANY_FACTOR = 10;
/** W pierwszym miesiącu nietypowy byłby każdy rachunek, nawet czynsz. */
const ANY_DAYS = 30;

interface Bought {
  entry: Entry;
  category: Category;
  date: string;
  amount: number;
  name: string;
  kind: string;
}

type Verdict = Pick<UnusualExpense, "basis" | "typical">;

/** Typowe odchylenie od mediany. */
function spread(values: number[], typical: number) {
  return median(values.map((value) => Math.abs(value - typical)));
}

function compareWithSame({ amount, date }: Bought, same: Bought[]): Verdict | null {
  const last = same[same.length - 1];
  if (same.length < SAME_COUNT) {
    const rare = daysBetween(last.date, date) >= RARE_DAYS;
    return rare && amount >= SAME_FACTOR * last.amount
      ? { basis: "last", typical: last.amount }
      : null;
  }
  const amounts = same.map((bought) => bought.amount);
  const typical = median(amounts);
  return amount >= SAME_FACTOR * typical &&
    amount > typical + SPREAD_FACTOR * spread(amounts, typical)
    ? { basis: "same", typical }
    : null;
}

function compareWithCategory({ amount }: Bought, others: Bought[]): Verdict | null {
  const amounts = others.map((bought) => bought.amount).sort((a, b) => a - b);
  const typical = median(amounts);
  const top = amounts[Math.floor(CATEGORY_TOP * (amounts.length - 1))];
  return amount >= CATEGORY_FACTOR * typical && amount > top ? { basis: "category", typical } : null;
}

/** Pierwszy taki wydatek w nowej kategorii, np. lodówka. */
function compareWithAny({ amount, date }: Bought, earlier: Bought[]): Verdict | null {
  if (earlier.length < CATEGORY_COUNT || daysBetween(earlier[0].date, date) < ANY_DAYS) return null;
  const typical = median(earlier.map((bought) => bought.amount));
  return amount >= ANY_FACTOR * typical ? { basis: "any", typical } : null;
}

/**
 * Nietypowe wydatki z podanych dni, od tego, który najbardziej odstaje. `expenses` to wydatki
 * razem z wcześniejszymi, z których wynika, co jest zwykłe.
 */
export function unusualExpenses(
  expenses: Entry[],
  categoryById: Map<Id, Category>,
  { from, until }: { from: string; until: string },
  count: number
): UnusualExpense[] {
  const history = withoutRules(expenses)
    .flatMap((entry): Bought[] => {
      const category = categoryOf(entry, categoryById);
      if (!category) return [];
      return [
        {
          entry,
          category,
          date: entry.date.slice(0, 10),
          amount: toGrosze(entry.amount),
          name: normalizeText(entry.description ?? ""),
          kind: normalizeText(category.name),
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  return history
    .filter(({ date }) => date >= from && date <= until)
    .flatMap((bought): UnusualExpense[] => {
      const oldest = shiftDay(bought.date, -HISTORY_DAYS);
      const earlier = history.filter(({ date }) => date < bought.date && date >= oldest);
      const alike = earlier.filter(({ kind }) => kind === bought.kind);
      const same = bought.name ? alike.filter(({ name }) => name === bought.name) : [];
      const verdict =
        same.length > 0
          ? compareWithSame(bought, same)
          : alike.length < CATEGORY_COUNT
            ? compareWithAny(bought, earlier)
            : compareWithCategory(bought, alike);
      if (!verdict || bought.amount - verdict.typical < MIN_EXCESS) return [];
      return [{ entry: bought.entry, category: bought.category, ...verdict }];
    })
    .sort((a, b) => toGrosze(b.entry.amount) - b.typical - (toGrosze(a.entry.amount) - a.typical))
    .slice(0, count);
}
