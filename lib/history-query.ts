// Transakcje w wersji 2.0: co jest w adresie, co przechodzi przez filtry i jak
// dzielić historię na strony (czysta logika). Filtry wspólne ze starym
// interfejsem (typ, kategorie, zlecenia, szukanie) są w lib/filters.ts;
// tu dochodzą konto, transfery oraz zakres dat i kwot. Pobieranie:
// lib/server/history.ts.

import { findAccount, type Account } from "@/lib/accounts";
import {
  dateKey,
  parseAmount,
  parseDateKey,
  toGrosze,
  type Category,
  type Entry,
  type Id,
} from "@/lib/budget";
import { groupEntries, type EntryGroup } from "@/lib/entry-groups";
import {
  EMPTY_FILTERS,
  filterTransactions,
  filtersFromParams,
  matchesQuery,
  sanitizeFilters,
  writeFilterParams,
  type HistoryFilters,
} from "@/lib/filters";
import { refundRow, refundTitle, type RefundDetails, type RefundRow } from "@/lib/refunds";
import { routeOf, transferRow, transferTitle, type Transfer, type TransferRow } from "@/lib/transfers";

export interface HistoryQuery extends HistoryFilters {
  /** Same transfery między kontami, bez wpisów. */
  transfersOnly: boolean;
  /** Jedno konto; null = wszystkie. */
  accountId: Id | null;
  /** Zakres dat `RRRR-MM-DD`, oba końce włącznie. */
  from: string | null;
  to: string | null;
  /** Zakres kwot w groszach, oba końce włącznie; dotyczy sumy wiersza. */
  min: number | null;
  max: number | null;
}

export const EMPTY_QUERY: HistoryQuery = {
  ...EMPTY_FILTERS,
  transfersOnly: false,
  accountId: null,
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

/** Wartość `typ` w adresie dla samych transferów. */
const TRANSFERS_PARAM = "transfer";

// Np. `?q=kawa&typ=wydatek&cat=…&konto=…&od=2026-12-01&do=2026-12-31&min=10&max=50,5`.
// Błędne wartości są pomijane, odwrócony zakres zamieniamy miejscami.
export function historyQueryFromParams(params: URLSearchParams): HistoryQuery {
  const filters = filtersFromParams(params);
  const date = (name: string) => {
    const value = params.get(name) ?? "";
    return isDateKey(value) ? value : null;
  };
  const [from, to] = ordered(date("od"), date("do"));
  const [min, max] = ordered(amountParam(params.get("min")), amountParam(params.get("max")));
  const account = params.get("konto") ?? "";
  return {
    ...filters,
    transfersOnly: params.get("typ") === TRANSFERS_PARAM,
    accountId: UUID.test(account) ? account : null,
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
  if (query.transfersOnly) params.set("typ", TRANSFERS_PARAM);
  if (query.accountId) params.set("konto", query.accountId);
  if (query.from) params.set("od", query.from);
  if (query.to) params.set("do", query.to);
  if (query.min !== null) params.set("min", formatGrosze(query.min));
  if (query.max !== null) params.set("max", formatGrosze(query.max));
  return params;
}

/** Wydatki z podanych dni w Transakcjach. */
export const expensesHref = (
  { from, to }: { from: string; to: string },
  patch: Partial<HistoryQuery> = {}
) => `/transakcje?${historyParams({ ...EMPTY_QUERY, type: "wydatek", from, to, ...patch })}`;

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
  (q.type || q.transfersOnly ? 1 : 0) +
  (q.recurring ? 1 : 0) +
  (q.accountId ? 1 : 0) +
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

/** Transfer nie ma typu, kategorii ani zlecenia, więc przy takich filtrach go nie ma. */
export const showsTransfers = (q: HistoryQuery) =>
  q.type === null && !q.recurring && q.categoryIds.length === 0;

/** Zwrot też nie, a przy „Transfery” chodzi tylko o transfery między własnymi kontami. */
export const showsRefunds = (q: HistoryQuery) => showsTransfers(q) && !q.transfersOnly;

/** Tylko transfery, bez kategorii, typu i zleceń, które ich nie dotyczą. */
export const onlyTransfers = (q: HistoryQuery): HistoryQuery => ({
  ...q,
  type: null,
  recurring: false,
  categoryIds: [],
  transfersOnly: true,
});

const inDates = (date: string, { from, to }: HistoryQuery) =>
  (!from || date >= from) && (!to || date <= to);

const inAmounts = (total: number, { min, max }: HistoryQuery) =>
  (min === null || total >= min) && (max === null || total <= max);

// Wiersze wpisów pasujące do zapytania. `entries` przychodzą od najnowszych, już
// zawężone do konta. Kwotę sprawdzamy po łączeniu, bo użytkownik filtruje to, co
// widzi: „od 40 zł” znajdzie trzy kawy po 15 zł.
export function selectGroups(
  entries: Entry[],
  categoryById: Map<Id, Category>,
  query: HistoryQuery,
  merge: boolean
): EntryGroup[] {
  if (query.transfersOnly) return [];
  const filters = sanitizeFilters({ ...query, sort: null }, categoryById);
  const matching = filterTransactions(entries, categoryById, filters).filter((t) =>
    inDates(t.date.slice(0, 10), query)
  );
  if (query.sort === "date_asc") matching.reverse();
  return groupEntries(matching, categoryById, merge).filter(
    // Wpis skarbonki ma w bazie typ, ale nie jest ani wydatkiem, ani przychodem.
    (g) => inAmounts(g.total, query) && (query.type === null || g.type === query.type)
  );
}

/** Transfery pasujące do zapytania; szukanie obejmuje opis, cel i nazwy kont. */
export function selectTransfers(
  transfers: Transfer[],
  accounts: Account[],
  query: HistoryQuery
): TransferRow[] {
  if (!showsTransfers(query)) return [];
  const { accountId } = query;
  return transfers.map(transferRow).filter(
    ({ date, total, transfer }) =>
      inDates(date, query) &&
      inAmounts(total, query) &&
      (!accountId || [transfer.from_account_id, transfer.to_account_id].includes(accountId)) &&
      matchesQuery(
        `transfer ${transfer.description ?? ""} ${transferTitle(transfer, accounts)} ${routeOf(transfer, accounts)}`,
        query.query
      )
  );
}

/** Zwroty pasujące do zapytania; szukanie obejmuje wydatek i nazwę znajomego. */
export function selectRefunds(refunds: RefundDetails[], query: HistoryQuery): RefundRow[] {
  if (!showsRefunds(query)) return [];
  return refunds.map(refundRow).filter(
    ({ date, total, refund }) =>
      inDates(date, query) &&
      inAmounts(total, query) &&
      (!query.accountId || refund.account_id === query.accountId) &&
      matchesQuery(`${refundTitle(refund)} ${refund.friend ?? ""}`, query.query)
  );
}

/** Konto z adresu mogło zniknąć (stary link) – wtedy filtr pomijamy. */
export const knownAccount = (query: HistoryQuery, accounts: Account[]): HistoryQuery =>
  query.accountId && !findAccount(accounts, query.accountId)
    ? { ...query, accountId: null }
    : query;

export interface Slice<T> {
  items: T[];
  /** Skąd zacząć następną stronę; null = to już koniec. */
  next: string | null;
}

const byAmount = (q: HistoryQuery) => q.sort === "amount_asc" || q.sort === "amount_desc";

// Strona gotowej listy. Przy kolejności po dacie kończy się zawsze pełnym dniem
// (suma dnia musi się zgadzać), a kursorem jest data; przy kwocie – numer wiersza.
export function sliceRows<T extends { date: string }>(
  rows: T[],
  query: HistoryQuery,
  cursor: string | null,
  size: number
): Slice<T> {
  if (byAmount(query)) {
    const start = cursor && /^\d{1,9}$/.test(cursor) ? Number(cursor) : 0;
    const end = start + size;
    return { items: rows.slice(start, end), next: end < rows.length ? String(end) : null };
  }

  const after = (row: T) =>
    cursor === null || (query.sort === "date_asc" ? row.date > cursor : row.date < cursor);
  const rest = rows.filter(after);
  let end = Math.min(size, rest.length);
  while (end > 0 && end < rest.length && rest[end].date === rest[end - 1].date) end++;
  return { items: rest.slice(0, end), next: end < rest.length ? rest[end - 1].date : null };
}

// Porcja wierszy z bazy ucięta w środku dnia: ostatni dzień może być niepełny,
// więc odkładamy go do następnej strony. `null`, gdy cała porcja to jeden dzień
// – trzeba pobrać większą.
export function wholeDays<T extends { date: string }>(rows: T[], limit: number): Slice<T> | null {
  if (rows.length < limit) return { items: rows, next: null };
  const lastDay = rows[rows.length - 1].date.slice(0, 10);
  const items = rows.filter((t) => t.date.slice(0, 10) !== lastDay);
  if (items.length === 0) return null;
  return { items, next: items[items.length - 1].date.slice(0, 10) };
}
