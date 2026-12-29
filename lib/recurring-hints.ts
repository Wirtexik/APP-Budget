// Płatności, które się powtarzają, a nie mają zlecenia (czysta logika). Aplikacja tylko
// podpowiada, a „Nie podpowiadaj” zapisuje klucz w `seen_notices`, więc działa na każdym
// urządzeniu. Kwoty w groszach. Pobieranie: lib/server/recurring.ts.

import {
  categoryOf,
  dateKey,
  paidAmount,
  parseDateKey,
  shiftDay,
  type Category,
  type CategoryType,
  type Entry,
  type Id,
} from "@/lib/budget";
import { isSaving } from "@/lib/categories";
import { daysBetween } from "@/lib/dashboard";
import { normalizeText } from "@/lib/filters";
import type { Frequency } from "@/lib/recurring";
import { ruleTitle, type Rule } from "@/lib/recurring-plan";

/** Wpis bez zlecenia, transferu i znajomego. */
export type RepeatRow = Pick<
  Entry,
  "amount" | "refunded" | "date" | "description" | "category_id" | "account_id"
>;

export interface RuleHint {
  key: string;
  /** Opis, a bez niego nazwa kategorii. */
  title: string;
  description: string;
  category: Category;
  accountId: Id | null;
  /** Ostatnia zapłacona kwota. */
  amount: number;
  frequency: Frequency;
  intervalCount: number;
  /** Od kiedy się powtarza. */
  since: string;
  /** Najbliższy przyszły termin. */
  next: string;
  yearly: number;
}

/** Tyle wstecz szukamy: trzy płatności kwartalne albo pół roku miesięcznych. */
export const HINT_DAYS = 200;
const MAX_HINTS = 3;

const PREFIX = "stala:";
/** Wzór dla bazy: te klucze zostają na zawsze, a stare powiadomienia znikają. */
export const HINT_PATTERN = `${PREFIX}%`;

/** Kolumna klucza mieści 120 znaków. */
export const hintKey = (type: CategoryType, title: string) =>
  `${PREFIX}${type}:${normalizeText(title).slice(0, 90)}`;

export const isHintKey = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith(PREFIX) && value.length <= 120;

interface Rhythm {
  frequency: Frequency;
  intervalCount: number;
  /** Odstęp w dniach; weekend i święto przesuwają płatność o kilka. */
  min: number;
  max: number;
  perYear: number;
}

const MONTHLY: Rhythm = { frequency: "monthly", intervalCount: 1, min: 26, max: 35, perYear: 12 };
const RHYTHMS: Rhythm[] = [
  { frequency: "weekly", intervalCount: 1, min: 6, max: 8, perYear: 52 },
  { frequency: "weekly", intervalCount: 2, min: 13, max: 15, perYear: 26 },
  MONTHLY,
  { frequency: "monthly", intervalCount: 3, min: 85, max: 97, perYear: 4 },
];

/** Większa zmiana kwoty to już zwykłe zakupy, a nie abonament. */
const MAX_SPREAD = 1.25;
/** Kto uzupełnia wpisy raz w tygodniu, ma do tylu dni opóźnienia. */
const LATE_DAYS = 7;

// 31. dzień w krótszym miesiącu to jego ostatni dzień, tak samo jak w bazie.
function addMonths(key: string, count: number) {
  const day = parseDateKey(key);
  const last = new Date(day.getFullYear(), day.getMonth() + count + 1, 0);
  return dateKey(new Date(last.getFullYear(), last.getMonth(), Math.min(day.getDate(), last.getDate())));
}

function nextTerm(last: string, { frequency, intervalCount }: Rhythm, today: string) {
  for (let n = 1; ; n++) {
    const term =
      frequency === "weekly" ? shiftDay(last, 7 * intervalCount * n) : addMonths(last, intervalCount * n);
    if (term > today) return term;
  }
}

interface Bought {
  date: string;
  amount: number;
  row: RepeatRow;
}

/** Ostatnie płatności w równym rytmie i podobnej kwocie, od najstarszej. */
function steadyRun(bought: Bought[], { min, max }: Rhythm) {
  let first = bought.length - 1;
  while (first > 0) {
    const [before, after] = [bought[first - 1], bought[first]];
    const gap = daysBetween(before.date, after.date);
    const [low, high] = [before.amount, after.amount].sort((a, b) => a - b);
    if (gap < min || gap > max || low === 0 || high / low > MAX_SPREAD) break;
    first--;
  }
  return bought.slice(first);
}

// Trzy razy w równym rytmie albo dwa razy co miesiąc z kwotą co do grosza. To drugie tylko
// wtedy, gdy innych takich zakupów nie było: dwie takie same kawy to jeszcze nie abonament.
const repeats = (run: Bought[], all: Bought[], rhythm: Rhythm) =>
  run.length >= 3 ||
  (rhythm === MONTHLY && run.length === 2 && all.length === 2 && run[0].amount === run[1].amount);

// Bez opisu zostaje kategoria z kwotą: „Rachunki” po 59,99 zł co miesiąc.
const groupKey = (type: CategoryType, title: string, row: RepeatRow) =>
  `${type}|${normalizeText(title)}|${row.description?.trim() ? "" : paidAmount(row)}`;

/** `hidden` – klucze, przy których padło „Nie podpowiadaj”. */
export function findHints(
  rows: RepeatRow[],
  rules: Rule[],
  categoryById: Map<Id, Category>,
  hidden: ReadonlySet<string>,
  today: string
): RuleHint[] {
  // Zlecenie o tej nazwie już jest, choćby wstrzymane albo zakończone.
  const known = new Set(
    rules.flatMap((rule) => {
      const category = categoryOf(rule, categoryById);
      return category ? [hintKey(category.type, ruleTitle(rule.description, category))] : [];
    })
  );

  const groups = new Map<string, { title: string; category: Category; days: Map<string, Bought> }>();
  for (const row of rows) {
    const category = categoryOf(row, categoryById);
    const date = row.date.slice(0, 10);
    if (!category || isSaving(category) || date > today) continue;
    const title = ruleTitle(row.description, category);
    const key = groupKey(category.type, title, row);
    const group = groups.get(key) ?? { title, category, days: new Map<string, Bought>() };
    // Nowszy wpis może mieć inną kategorię albo pisownię; wygrywa ostatni.
    group.title = title;
    group.category = category;
    group.days.set(date, { date, amount: paidAmount(row), row });
    groups.set(key, group);
  }

  const hints: RuleHint[] = [];
  for (const { title, category, days } of groups.values()) {
    const key = hintKey(category.type, title);
    if (known.has(key) || hidden.has(key)) continue;
    const bought = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    const last = bought[bought.length - 1];
    for (const rhythm of RHYTHMS) {
      const run = steadyRun(bought, rhythm);
      if (!repeats(run, bought, rhythm)) continue;
      // Dawno jej nie było, więc pewnie już się skończyła.
      if (daysBetween(last.date, today) > rhythm.max + LATE_DAYS) continue;
      hints.push({
        key,
        title,
        description: last.row.description?.trim() ?? "",
        category,
        accountId: last.row.account_id,
        amount: last.amount,
        frequency: rhythm.frequency,
        intervalCount: rhythm.intervalCount,
        since: run[0].date,
        next: nextTerm(last.date, rhythm, today),
        yearly: last.amount * rhythm.perYear,
      });
      break;
    }
  }
  // Dwie płatności bez opisu z jednej kategorii mają wspólny klucz; zostaje większa.
  const seen = new Set<string>();
  return hints
    .sort((a, b) => b.yearly - a.yearly)
    .filter(({ key }) => !seen.has(key) && seen.add(key))
    .slice(0, MAX_HINTS);
}
