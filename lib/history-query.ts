// Transakcje w wersji 2.0: co jest w adresie, co przechodzi przez filtry i jak
// dzielić historię na strony (czysta logika). Filtry wspólne ze starym
// interfejsem (typ, kategorie, zlecenia, szukanie) są w lib/filters.ts;
// tu dochodzą zakres dat i kwot. Pobieranie: lib/server/history.ts.

import {
  dateKey,
  parseAmount,
  parseDateKey,
  toGrosze,
  type Category,
  type Id,
  type Transaction,
} from "@/lib/budget";
import { groupEntries, signedTotal, type EntryGroup } from "@/lib/entry-groups";
import {
  EMPTY_FILTERS,
  filterTransactions,
  filtersFromParams,
  sanitizeFilters,
  writeFilterParams,
  type HistoryFilters,
} from "@/lib/filters";

export interface HistoryQuery extends HistoryFilters {
  /** Zakres dat `RRRR-MM-DD`, oba końce włącznie. */
  from: string | null;
  to: string | null;
  /** Zakres kwot w groszach, oba końce włącznie; dotyczy sumy wiersza. */
  min: number | null;
  max: number | null;
}

export const EMPTY_QUERY: HistoryQuery = {
  ...EMPTY_FILTERS,
  from: null,
  to: null,
  min: null,
  max: null,
};

/** Poprawna data z kalendarza („2026-02-30” to nie data). */
export function isDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function amountParam(value: string | null) {
  const amount = value ? parseAmount(value) : null;
  return amount === null ? null : toGrosze(amount);
}

const ordered = <T extends string | number>(a: T | null, b: T | null): [T | null, T | null] =>
  a !== null && b !== null && a > b ? [b, a] : [a, b];

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Np. `?q=kawa&typ=wydatek&cat=…&od=2026-12-01&do=2026-12-31&min=10&max=50,5`.
// Błędne wartości są pomijane, odwrócony zakres zamieniamy miejscami.
export function historyQueryFromParams(params: URLSearchParams): HistoryQuery {
  const filters = filtersFromParams(params);
  const date = (name: string) => {
    const value = params.get(name) ?? "";
    return isDateKey(value) ? value : null;
  };
  const [from, to] = ordered(date("od"), date("do"));
  const [min, max] = ordered(amountParam(params.get("min")), amountParam(params.get("max")));
  return {
    ...filters,
    // „Od najnowszych” to kolejność domyślna. Id trafiają do zapytania, więc
    // przepuszczamy tylko prawdziwe uuid.
    sort: filters.sort === "date_desc" ? null : filters.sort,
    categoryIds: filters.categoryIds.filter((id) => UUID.test(id)),
    from,
    to,
    min,
    max,
  };
}

export const formatGrosze = (grosze: number) => String(grosze / 100).replace(".", ",");

export function historyParams(query: HistoryQuery): URLSearchParams {
  const params = new URLSearchParams();
  writeFilterParams({ ...query, query: query.query.trim() }, params);
  if (query.from) params.set("od", query.from);
  if (query.to) params.set("do", query.to);
  if (query.min !== null) params.set("min", formatGrosze(query.min));
  if (query.max !== null) params.set("max", formatGrosze(query.max));
  return params;
}

export interface PeriodPreset {
  label: string;
  from: string;
  to: string;
}

// Gotowe okresy w filtrach; `today` jako `RRRR-MM-DD`.
export function periodPresets(today: string): PeriodPreset[] {
  const day = parseDateKey(today);
  const [y, m] = [day.getFullYear(), day.getMonth()];
  const range = (from: Date, to: Date) => ({ from: dateKey(from), to: dateKey(to) });
  return [
    { label: "Ten miesiąc", ...range(new Date(y, m, 1), new Date(y, m + 1, 0)) },
    { label: "Poprzedni miesiąc", ...range(new Date(y, m - 1, 1), new Date(y, m, 0)) },
    { label: "Ten rok", ...range(new Date(y, 0, 1), new Date(y, 11, 31)) },
    { label: "Poprzedni rok", ...range(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31)) },
  ];
}

/** Liczba na przycisku „Filtry”: bez wyszukiwania i sortowania, zakres = 1. */
export const filterCount = (q: HistoryQuery) =>
  (q.type ? 1 : 0) +
  (q.recurring ? 1 : 0) +
  q.categoryIds.length +
  (q.from || q.to ? 1 : 0) +
  (q.min !== null || q.max !== null ? 1 : 0);

/** Czy cokolwiek zawęża listę (samo sortowanie nie). */
export const isNarrowed = (q: HistoryQuery) => filterCount(q) > 0 || q.query.trim() !== "";

/**
 * Pełna historia od najnowszych: jedyny przypadek, w którym wystarczy pobierać
 * kolejne porcje. Szukanie, sumy i sortowanie po kwocie potrzebują wszystkich
 * pasujących wpisów.
 */
export const isPlain = (q: HistoryQuery) => !isNarrowed(q) && q.sort === null;

// Wiersze pasujące do zapytania, w kolejności do pokazania. `transactions`
// przychodzą od najnowszych. Kwotę sprawdzamy po łączeniu, bo użytkownik
// filtruje to, co widzi: „od 40 zł” znajdzie trzy kawy po 15 zł.
export function selectGroups(
  transactions: Transaction[],
  categoryById: Map<Id, Category>,
  query: HistoryQuery,
  merge: boolean
): EntryGroup[] {
  const filters = sanitizeFilters({ ...query, sort: null }, categoryById);
  const matching = filterTransactions(transactions, categoryById, filters).filter((t) => {
    const date = t.date.slice(0, 10);
    return (!query.from || date >= query.from) && (!query.to || date <= query.to);
  });
  if (query.sort === "date_asc") matching.reverse();

  const groups = groupEntries(matching, categoryById, merge).filter(
    (g) =>
      (query.min === null || g.total >= query.min) && (query.max === null || g.total <= query.max)
  );
  if (query.sort === "amount_desc") groups.sort((a, b) => b.total - a.total);
  if (query.sort === "amount_asc") groups.sort((a, b) => a.total - b.total);
  return groups;
}

export interface HistorySummary {
  /** Liczba pojedynczych wpisów. */
  entries: number;
  /** W groszach. */
  income: number;
  expenses: number;
}

export function summarize(groups: EntryGroup[]): HistorySummary {
  const summary: HistorySummary = { entries: 0, income: 0, expenses: 0 };
  for (const group of groups) {
    summary.entries += group.entries.length;
    const signed = signedTotal(group);
    if (signed > 0) summary.income += signed;
    else summary.expenses -= signed;
  }
  return summary;
}

export interface Slice<T> {
  items: T[];
  /** Skąd zacząć następną stronę; null = to już koniec. */
  next: string | null;
}

const byAmount = (q: HistoryQuery) => q.sort === "amount_asc" || q.sort === "amount_desc";

// Strona gotowej listy. Przy kolejności po dacie kończy się zawsze pełnym dniem
// (suma dnia musi się zgadzać), a kursorem jest data; przy kwocie – numer wiersza.
export function sliceGroups(
  groups: EntryGroup[],
  query: HistoryQuery,
  cursor: string | null,
  size: number
): Slice<EntryGroup> {
  if (byAmount(query)) {
    const start = cursor && /^\d{1,9}$/.test(cursor) ? Number(cursor) : 0;
    const end = start + size;
    return { items: groups.slice(start, end), next: end < groups.length ? String(end) : null };
  }

  const after = (g: EntryGroup) =>
    cursor === null || (query.sort === "date_asc" ? g.date > cursor : g.date < cursor);
  const rest = groups.filter(after);
  let end = Math.min(size, rest.length);
  while (end > 0 && end < rest.length && rest[end].date === rest[end - 1].date) end++;
  return { items: rest.slice(0, end), next: end < rest.length ? rest[end - 1].date : null };
}

// Porcja wierszy z bazy ucięta w środku dnia: ostatni dzień może być niepełny,
// więc odkładamy go do następnej strony. `null`, gdy cała porcja to jeden dzień
// – trzeba pobrać większą.
export function wholeDays(rows: Transaction[], limit: number): Slice<Transaction> | null {
  if (rows.length < limit) return { items: rows, next: null };
  const lastDay = rows[rows.length - 1].date.slice(0, 10);
  const items = rows.filter((t) => t.date.slice(0, 10) !== lastDay);
  if (items.length === 0) return null;
  return { items, next: items[items.length - 1].date.slice(0, 10) };
}
