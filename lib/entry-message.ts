import type { CategoryType } from "@/lib/budget";
import { dateKey, parseDateKey } from "@/lib/budget";
import { money, signedMoney } from "@/lib/money";

/** Zapisany wpis razem z takimi samymi z tego dnia (patrz lib/entry-groups.ts). */
export interface SavedEntry {
  title: string;
  type: CategoryType;
  date: string;
  /** Kwota tego wpisu, w groszach. */
  amount: number;
  /** Ile jest takich samych tego dnia, z tym włącznie. */
  count: number;
  /** Ich suma, w groszach. */
  total: number;
}

function dayWord(date: string, today: string) {
  if (date === today) return "dziś";
  const day = parseDateKey(today);
  const yesterday = dateKey(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1));
  return date === yesterday ? "wczoraj" : "tego dnia";
}

/** Komunikat po dodaniu, np. „Kawa: to już 4. raz dziś, razem 59,50 zł”. */
export function savedMessage(entry: SavedEntry, today: string) {
  if (entry.count > 1) {
    return `${entry.title}: to już ${entry.count}. raz ${dayWord(entry.date, today)}, razem ${money(entry.total)}`;
  }
  const sign = entry.type === "przychod" ? 1 : -1;
  return `Dodano: ${entry.title}, ${signedMoney(sign * entry.amount)}`;
}
