import { settingLabel, type AccountOutcome, type Movement } from "@/lib/balance-question";
import { shiftDay, toGrosze, type CategoryType, type Entry } from "@/lib/budget";
import { friendRemovalNote } from "@/lib/friend-transfers";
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

/** Same kwoty i konta, bez dat. */
const amounts = (movement: Movement) =>
  JSON.stringify(movement.map(({ accountId, amount }) => [accountId, amount]));

/**
 * Dlaczego saldo stoi w miejscu, choć zmieniły się kwoty: wpis jest sprzed chwili,
 * w której je ustawiono, więc saldo już go uwzględnia. null, gdy nie ma czego
 * tłumaczyć, np. po poprawce samego opisu.
 */
export function unchangedNote(
  outcomes: AccountOutcome[],
  { before, after }: { before: Movement; after: Movement },
  today: string
) {
  if (amounts(before) === amounts(after)) return null;
  const still = outcomes.filter(({ included }) => included);
  if (still.length === 0) return null;
  if (still.length > 1) return "Salda obu kont bez zmian: ustawiono je później.";
  const [{ account }] = still;
  return `Saldo konta ${account.name} bez zmian: ustawiono je ${settingLabel(account, today)}, a to było wcześniej.`;
}

/** Pytanie przed usunięciem, razem z tym, co stanie się poza samym wpisem. */
export function removalQuestion(entry: Pick<Entry, "refunded" | "friend">) {
  const notes = [
    entry.friend && friendRemovalNote(entry.friend),
    toGrosze(entry.refunded) > 0 && "Zwrot znów będzie czekał na Twoją decyzję.",
  ].filter(Boolean);
  return notes.length > 0 ? `Usunąć ten wpis? ${notes.join(" ")}` : "Na pewno usunąć ten wpis?";
}

/** Komunikat po dodaniu, np. „Kawa: to już 4. raz dziś, razem 59,50 zł”. */
export function savedMessage(entry: SavedEntry, today: string) {
  if (entry.count > 1) {
    return `${entry.title}: to już ${entry.count}. raz ${dayWord(entry.date, today)}, razem ${money(entry.total)}`;
  }
  const sign = entry.type === "przychod" ? 1 : -1;
  return `Dodano: ${entry.title}, ${signedMoney(sign * entry.amount)}`;
}
