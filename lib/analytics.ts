// Analityka (czysta logika): okres z adresu i to, co z wpisów wynika dla miesiąca albo roku.
// Granicą jest dziś, tak jak na Pulpicie: wpisy z przyszłą datą jeszcze się nie liczą. Kwoty
// w groszach, po zwrotach. Osobno stoją prognoza (lib/forecast.ts), nietypowe wydatki
// (lib/unusual.ts), mapa dni (lib/day-map.ts) i zdania raportu (lib/report-message.ts).
// Pobieranie: lib/server/analytics.ts.

import { categoryOf, toGrosze, type Category, type Entry, type Id } from "@/lib/budget";
import { isMonthKey, monthOf, shiftMonth } from "@/lib/calendar";
import { flowType } from "@/lib/categories";
import {
  MONTHS,
  comparisonDay,
  daysBetween,
  monthAndYear,
  monthEnd,
  monthFlows,
  type CategoryTotal,
  type FlowRow,
  type MonthFlow,
} from "@/lib/dashboard";
import { groupDescription, groupEntries, groupTitle } from "@/lib/entry-groups";
import { normalizeText } from "@/lib/filters";

type Categories = Map<Id, Category>;

const PATH = "/analityka";
const YEAR = /^\d{4}$/;
/** Wcześniejszych wpisów nikt nie ma, a adres mógłby wskazać dowolny rok. */
const FIRST_YEAR = "2000";

/** Oglądany okres: miesiąc `RRRR-MM` albo rok `RRRR`. */
export type Span = string;

export const isYear = (span: Span) => YEAR.test(span);

/** Raport kończy się na dziś, więc przyszłego okresu nie ma. */
export const canShowSpan = (span: Span, today: string) =>
  span >= FIRST_YEAR && span <= today.slice(0, span.length);

/** Np. `?miesiac=2026-11` albo `?rok=2026`. Błędny albo przyszły okres to bieżący miesiąc. */
export function spanFromParams(params: Pick<URLSearchParams, "get">, today: string): Span {
  const asked = params.get("rok") ?? params.get("miesiac") ?? "";
  const known = isYear(asked) || isMonthKey(asked);
  return known && canShowSpan(asked, today) ? asked : monthOf(today);
}

/** Bieżący miesiąc nie trafia do adresu. */
export function spanHref(span: Span, today: string) {
  if (span === monthOf(today)) return PATH;
  return `${PATH}?${isYear(span) ? "rok" : "miesiac"}=${span}`;
}

/** Poprzedni albo następny miesiąc lub rok. */
export const stepSpan = (span: Span, by: number): Span =>
  isYear(span) ? String(Number(span) + by) : shiftMonth(span, by);

/** Przełącznik „Miesiąc / Rok”. Z bieżącego roku wraca się do tego miesiąca, z minionego do grudnia. */
export function switchSpan(span: Span, toYear: boolean, today: string): Span {
  const year = span.slice(0, 4);
  if (toYear) return year;
  if (!isYear(span)) return span;
  return year === today.slice(0, 4) ? monthOf(today) : `${year}-12`;
}

export const spanLabel = (span: Span) => (isYear(span) ? `Rok ${span}` : monthAndYear(span));

export interface SpanDays {
  from: string;
  /** Ostatni dzień okresu. */
  to: string;
  /** Dokąd sięga raport: ostatni dzień, a w bieżącym okresie dziś. */
  until: string;
}

export function spanDays(span: Span, today: string): SpanDays {
  const from = isYear(span) ? `${span}-01-01` : `${span}-01`;
  const to = isYear(span) ? `${span}-12-31` : monthEnd(from);
  return { from, to, until: to < today ? to : today };
}

/** Wpis potrzebny do sum, który wie, czy powstał ze stałej płatności. */
export type ReportRow = FlowRow & Pick<Entry, "recurring_rule_id">;

const day = (row: { date: string }) => row.date.slice(0, 10);
const cost = (row: { amount: number }) => toGrosze(row.amount);

/** Wydatki z podanych dni, bez tych, które wróciły w całości. */
export const expensesIn = <T extends FlowRow>(
  rows: T[],
  categoryById: Categories,
  from: string,
  until: string
): T[] =>
  rows.filter(
    (row) =>
      day(row) >= from &&
      day(row) <= until &&
      cost(row) > 0 &&
      flowType(categoryOf(row, categoryById)) === "wydatek"
  );

/** Stałe płatności znamy z góry, więc o zwyczajach mówią tylko pozostałe wydatki. */
export const withoutRules = <T extends ReportRow>(rows: T[]) =>
  rows.filter((row) => row.recurring_rule_id === null);

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Dzień pierwszego wpisu, którego nie zapisała sama aplikacja; null, gdy takiego nie ma. */
export function firstRecorded(rows: ReportRow[]): string | null {
  const [first] = withoutRules(rows).map(day).sort();
  return first ?? null;
}

export interface Recorded {
  /** Od kiedy wpisy są prowadzone bez dłuższej przerwy. */
  since: string;
  /** Dzień ostatniego wpisu. */
  last: string;
}

/** Po przerwie dłuższej niż trzy tygodnie nie wiadomo, co się wtedy działo. */
const MAX_GAP = 21;

/**
 * Za jaki czas przed podanym dniem aplikacja zna wydatki. Wpisy ze stałych płatności się nie
 * liczą, bo powstają same. null, gdy ostatni ręczny wpis jest zbyt dawno.
 */
export function recordedBefore(rows: ReportRow[], until: string): Recorded | null {
  const days = withoutRules(rows)
    .map(day)
    .filter((date) => date <= until)
    .sort((a, b) => b.localeCompare(a));
  const [last] = days;
  if (!last || daysBetween(last, until) > MAX_GAP) return null;
  let since = last;
  for (const date of days) {
    if (daysBetween(date, since) > MAX_GAP) break;
    since = date;
  }
  return { since, last };
}

/** Kto zaczął najpóźniej tego dnia, ma w aplikacji praktycznie cały miesiąc. */
const LAST_START_DAY = 7;

/** Pierwszy miesiąc zapisany w całości. */
export const firstFullMonth = (since: string) =>
  Number(since.slice(8, 10)) <= LAST_START_DAY ? monthOf(since) : shiftMonth(monthOf(since), 1);

/**
 * Od którego miesiąca jest z czym porównać. Bez tego ktoś, kto zaczął 20 stycznia, zobaczyłby
 * w lutym wydatki kilka razy większe. null, gdy nie wiadomo.
 */
export const comparesFrom = (recorded: Recorded | null) =>
  recorded && shiftMonth(firstFullMonth(recorded.since), 1);

/** Wspólne dla wszystkich kart miesiąca. */
export interface MonthScope {
  /** `RRRR-MM`. */
  month: string;
  today: string;
  range: SpanDays;
  categoryById: Categories;
  /** Wszystkie pobrane wpisy, także z poprzednich miesięcy. */
  entries: Entry[];
  /** Same wydatki z tego miesiąca. */
  expenses: Entry[];
  recorded: Recorded | null;
  /** Czy jest z czym porównać, czyli poprzedni miesiąc jest zapisany w całości. */
  compare: boolean;
  /** Od którego miesiąca pojawi się porównanie; null, gdy już jest albo go nie będzie. */
  waitsFor: string | null;
}

export function monthScope(
  month: string,
  today: string,
  entries: Entry[],
  categories: Category[]
): MonthScope {
  const range = spanDays(month, today);
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const recorded = recordedBefore(entries, range.until);
  const since = comparesFrom(recorded);
  const compare = since !== null && month >= since;
  // Obietnica jest dla nowych osób. Komuś, kto wpisuje rzadko, powtarzałaby się co miesiąc.
  const isNew = month === monthOf(today) && firstRecorded(entries) === recorded?.since;
  return {
    month,
    today,
    range,
    categoryById,
    entries,
    expenses: expensesIn(entries, categoryById, range.from, range.until),
    recorded,
    compare,
    waitsFor: isNew && !compare ? since : null,
  };
}

export interface Trend {
  /** Od początku miesiąca. */
  total: number;
  /** Do tego samego dnia poprzedniego miesiąca (`comparisonDay`). */
  before: number;
  /** Ostatnie 12 miesięcy; na końcu ten oglądany. */
  months: number[];
}

export type CategoryTrend = CategoryTotal & Trend;

/** Kategorie z wydatkami w tym albo w poprzednim miesiącu, od największych, i suma wszystkich. */
export function categoryTrends(
  rows: FlowRow[],
  categoryById: Categories,
  until: string
): { rows: CategoryTrend[]; all: Trend } {
  const current = monthOf(until);
  const months = Array.from({ length: MONTHS }, (_, i) => shiftMonth(current, i + 1 - MONTHS));
  const compared = comparisonDay(until);
  const blank = (): Trend => ({ total: 0, before: 0, months: months.map(() => 0) });
  const all = blank();
  const trends = new Map<string, CategoryTrend>();

  for (const row of expensesIn(rows, categoryById, `${months[0]}-01`, until)) {
    const category = categoryOf(row, categoryById);
    if (!category) continue;
    const key = normalizeText(category.name);
    const trend = trends.get(key) ?? { category, ids: [], ...blank() };
    if (!trend.ids.includes(category.id)) trend.ids.push(category.id);
    const month = monthOf(row.date);
    for (const sum of [trend, all]) {
      sum.months[months.indexOf(month)] += cost(row);
      if (month === current) sum.total += cost(row);
      else if (month === monthOf(compared) && day(row) <= compared) sum.before += cost(row);
    }
    trends.set(key, trend);
  }

  return {
    rows: [...trends.values()]
      .filter(({ total, before }) => total > 0 || before > 0)
      .sort(
        (a, b) =>
          b.total - a.total ||
          b.before - a.before ||
          a.category.name.localeCompare(b.category.name, "pl")
      ),
    all,
  };
}

export interface WeekBar {
  /** Numery dni miesiąca, np. 8 i 14. */
  first: number;
  last: number;
  total: number;
  /** Te same dni poprzedniego miesiąca. */
  before: number;
  phase: "past" | "now" | "ahead";
}

const WEEK_STARTS = [1, 8, 15, 22, 29];
const pad = (n: number) => String(n).padStart(2, "0");

/** Wydatki po siedem dni od pierwszego; ostatni słupek to reszta miesiąca, a w lutym go nie ma. */
export function weekBars(
  rows: FlowRow[],
  categoryById: Categories,
  month: string,
  today: string
): WeekBar[] {
  const { to, until } = spanDays(month, today);
  const length = Number(to.slice(8, 10));
  const bars = WEEK_STARTS.filter((first) => first <= length).map((first): WeekBar => {
    const last = Math.min(first + 6, length);
    const phase =
      `${month}-${pad(first)}` > today ? "ahead" : `${month}-${pad(last)}` >= today ? "now" : "past";
    return { first, last, total: 0, before: 0, phase };
  });
  for (const row of expensesIn(rows, categoryById, `${shiftMonth(month, -1)}-01`, until)) {
    const bar = bars[Math.floor((Number(day(row).slice(8)) - 1) / 7)];
    if (!bar) continue;
    if (monthOf(row.date) === month) bar.total += cost(row);
    else bar.before += cost(row);
  }
  return bars;
}

/** „8–14”, a jeden dzień to samo „29”. */
export const weekLabel = ({ first, last }: Pick<WeekBar, "first" | "last">) =>
  first === last ? String(first) : `${first}–${last}`;

/** Największe pojedyncze wydatki; z równych ten późniejszy. */
export const largestOf = <T extends FlowRow>(expenses: T[], count: number): T[] =>
  [...expenses]
    .sort((a, b) => cost(b) - cost(a) || b.date.localeCompare(a.date))
    .slice(0, count);

export interface FrequentPurchase {
  key: string;
  title: string;
  /** Do szukania w Transakcjach; pusty, gdy wpisy nie mają opisu. */
  description: string;
  category: Category;
  ids: Id[];
  count: number;
  total: number;
}

const MIN_TIMES = 3;

/**
 * Co kupowano co najmniej trzy razy, od największej sumy. „Takie same” znaczy to samo, co przy
 * łączeniu wpisów w Transakcjach, tylko w całym okresie zamiast w jednym dniu.
 */
export function frequentPurchases(
  expenses: Entry[],
  categoryById: Categories,
  count: number
): FrequentPurchase[] {
  const anyDay = withoutRules(expenses).map((entry) => ({ ...entry, date: "" }));
  return groupEntries(anyDay, categoryById, true)
    .filter(({ entries }) => entries.length >= MIN_TIMES)
    .sort((a, b) => b.total - a.total)
    .flatMap((group): FrequentPurchase[] => {
      const category = categoryOf(group.entries[0], categoryById);
      if (!category) return [];
      return [
        {
          key: group.key,
          title: groupTitle(group, category),
          description: groupDescription(group),
          category,
          ids: [...new Set(group.entries.flatMap(({ category_id }) => category_id ?? []))],
          count: group.entries.length,
          total: group.total,
        },
      ];
    })
    .slice(0, count);
}

export interface YearMonth extends MonthFlow {
  /** Od pierwszego miesiąca z wpisami do bieżącego; poza nimi nie ma czego pokazać. */
  known: boolean;
}

export function yearMonths(
  rows: FlowRow[],
  categoryById: Categories,
  year: string,
  today: string
): YearMonth[] {
  const first = rows.reduce<string | null>(
    (earliest, row) => (earliest && earliest <= day(row) ? earliest : day(row)),
    null
  );
  return monthFlows(rows, categoryById, `${year}-12-31`).map((flow) => ({
    ...flow,
    known: first !== null && flow.month >= monthOf(first) && flow.month <= monthOf(today),
  }));
}

/**
 * Zamknięte miesiące zapisane w całości: z nich liczy się średnia. Miesiąc bez żadnego wydatku
 * to pewnie przerwa w prowadzeniu budżetu, a nie najtańszy miesiąc roku. `first` to dzień
 * pierwszego wpisu (`firstRecorded`).
 */
export const fullMonths = (months: YearMonth[], first: string | null, today: string): MonthFlow[] =>
  months.filter(
    ({ month, expenses }) =>
      first !== null && month >= firstFullMonth(first) && month < monthOf(today) && expenses > 0
  );
