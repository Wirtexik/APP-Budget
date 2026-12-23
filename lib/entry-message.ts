import type { AccountOutcome, Movement } from "@/lib/balance-question";
import { shiftDay, type CategoryType } from "@/lib/budget";
import { pastDayLabel } from "@/lib/dashboard";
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
  return date === shiftDay(today, -1) ? "wczoraj" : "tego dnia";
}

/**
 * Dlaczego saldo stoi w miejscu, choć zmieniły się kwoty: wpis jest sprzed dnia,
 * w którym je ustawiono, więc saldo już go uwzględnia. null, gdy nie ma czego
 * tłumaczyć, np. po poprawce samego opisu.
 */
export function unchangedNote(
  outcomes: AccountOutcome[],
  { before, after }: { before: Movement | null; after: Movement | null },
  today: string
) {
  if (JSON.stringify(before?.changes) === JSON.stringify(after?.changes)) return null;
  const latest = [before?.date ?? "", after?.date ?? ""].sort()[1];
  const older = outcomes.filter(({ account }) => latest < account.opening_date);
  if (older.length === 0) return null;
  if (older.length > 1) return "Salda obu kont bez zmian: ustawiono je później.";
  const [{ account }] = older;
  return `Saldo konta ${account.name} bez zmian: ustawiono je ${pastDayLabel(account.opening_date, today)}, a to było wcześniej.`;
}

/** Komunikat po dodaniu, np. „Kawa: to już 4. raz dziś, razem 59,50 zł”. */
export function savedMessage(entry: SavedEntry, today: string) {
  if (entry.count > 1) {
    return `${entry.title}: to już ${entry.count}. raz ${dayWord(entry.date, today)}, razem ${money(entry.total)}`;
  }
  const sign = entry.type === "przychod" ? 1 : -1;
  return `Dodano: ${entry.title}, ${signedMoney(sign * entry.amount)}`;
}
