// Pulpit (czysta logika): sumy miesięcy, płatności przed nami i stan miesiąca.
// Granicą jest dzisiejszy dzień: wpisy do dziś to przychody i wydatki, a to, co
// później (zlecenia stałe i wpisy z przyszłą datą), to płatności przed nami.
// Kwoty w groszach. Pobieranie: lib/server/dashboard.ts.

import {
  DAY_MONTH,
  MONTH_NAMES,
  categoryOf,
  dateKey,
  parseDateKey,
  toGrosze,
  type Category,
  type Id,
  type Transaction,
} from "@/lib/budget";
import { flowType } from "@/lib/categories";
import { normalizeText } from "@/lib/filters";
import type { LimitPlan } from "@/lib/limits";
import { longDate } from "@/lib/piggy-bank";
import type { UpcomingOccurrence } from "@/lib/recurring";

type Categories = Map<Id, Category>;

/** Do sum wystarczą trzy kolumny wpisu. */
export type FlowRow = Pick<Transaction, "amount" | "date" | "category_id">;

export interface Flow {
  income: number;
  expenses: number;
}

export interface MonthFlow extends Flow {
  /** `RRRR-MM`. */
  month: string;
}

/** Ile miesięcy, razem z bieżącym, pokazuje wykres. */
export const MONTHS = 12;
/** Jak daleko patrzymy na płatności; obejmuje resztę miesiąca i tygodnia. */
const PAYMENT_DAYS = 30;

const day = (row: { date: string }) => row.date.slice(0, 10);

// Składniki daty mogą wyjść poza zakres („dzień 0” = ostatni poprzedniego
// miesiąca) – `Date` sam je przelicza.
function shift(key: string, { months = 0, days = 0 }: { months?: number; days?: number }) {
  const date = parseDateKey(key);
  return dateKey(new Date(date.getFullYear(), date.getMonth() + months, date.getDate() + days));
}

export const monthStart = (key: string) => `${key.slice(0, 7)}-01`;

export const monthEnd = (key: string) =>
  shift(shift(monthStart(key), { months: 1 }), { days: -1 });

/** Końce ostatnich miesięcy, od najstarszego; bieżący kończy się dziś. */
export const monthEnds = (today: string, count: number) =>
  Array.from({ length: count }, (_, i) =>
    i === count - 1 ? today : monthEnd(shift(monthStart(today), { months: i + 1 - count }))
  );

/** Od kiedy potrzebne są wpisy. */
export const flowStart = (today: string) => shift(monthStart(today), { months: 1 - MONTHS });

export const paymentHorizon = (today: string) => shift(today, { days: PAYMENT_DAYS });

const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / 86_400_000;

/** Ile dni od `from` do `to`; ujemne, gdy `to` jest wcześniej. */
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

function add(flow: Flow, row: FlowRow, categoryById: Categories) {
  const type = flowType(categoryOf(row, categoryById));
  if (type === "przychod") flow.income += toGrosze(row.amount);
  else if (type === "wydatek") flow.expenses += toGrosze(row.amount);
}

/** Ostatnie miesiące od najstarszego, także te bez wpisów. */
export function monthFlows(rows: FlowRow[], categoryById: Categories, today: string): MonthFlow[] {
  const flows = Array.from({ length: MONTHS }, (_, i): MonthFlow => ({
    month: shift(monthStart(today), { months: i + 1 - MONTHS }).slice(0, 7),
    income: 0,
    expenses: 0,
  }));
  const byMonth = new Map(flows.map((flow) => [flow.month, flow]));
  for (const row of rows) {
    const flow = byMonth.get(row.date.slice(0, 7));
    if (flow && day(row) <= today) add(flow, row, categoryById);
  }
  return flows;
}

// Dzień, do którego liczymy poprzedni miesiąc przy porównaniu: ten sam co dziś.
// Z pełnym miesiącem na początku każdego nowego wychodziłby spadek o 90%.
// Ostatniego dnia porównujemy już całe miesiące, choć mają różną długość.
export function comparisonDay(today: string) {
  const lastBefore = shift(monthStart(today), { days: -1 });
  if (today === monthEnd(today)) return lastBefore;
  const sameDay = `${lastBefore.slice(0, 7)}-${today.slice(8, 10)}`;
  return sameDay < lastBefore ? sameDay : lastBefore;
}

/** Suma od początku miesiąca (albo od `from`) do podanego dnia włącznie. */
export function flowUntil(
  rows: FlowRow[],
  categoryById: Categories,
  until: string,
  from = monthStart(until)
): Flow {
  const flow: Flow = { income: 0, expenses: 0 };
  for (const row of rows) {
    if (day(row) >= from && day(row) <= until) add(flow, row, categoryById);
  }
  return flow;
}

/** Zmiana w pełnych procentach; null, gdy nie ma z czym porównać. */
export const changePercent = (now: number, before: number) =>
  before > 0 ? Math.round(((now - before) / before) * 100) : null;

export interface CategoryTotal {
  category: Category;
  /** Kilka, gdy w bazie są stare duplikaty tej samej nazwy. */
  ids: Id[];
  total: number;
}

/**
 * Wydatki od początku miesiąca (albo od `from`) do podanego dnia wg kategorii, od największych.
 * Bez tych, które wróciły w całości.
 */
export function expensesByCategory(
  rows: FlowRow[],
  categoryById: Categories,
  until: string,
  from = monthStart(until)
): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  for (const row of rows) {
    const category = categoryOf(row, categoryById);
    if (!category || flowType(category) !== "wydatek") continue;
    if (day(row) < from || day(row) > until) continue;
    const key = normalizeText(category.name);
    const entry = totals.get(key) ?? { category, ids: [], total: 0 };
    if (!entry.ids.includes(category.id)) entry.ids.push(category.id);
    entry.total += toGrosze(row.amount);
    totals.set(key, entry);
  }
  return [...totals.values()]
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.total - a.total || a.category.name.localeCompare(b.category.name, "pl"));
}

export interface ExpenseSlice {
  label: string;
  /** null dla „Pozostałych”. */
  category: Category | null;
  ids: Id[];
  total: number;
}

/** Pozycje wykresu „Na co poszło”: ponad `limit` kategorii najmniejsze idą razem. */
export function expenseSlices(totals: CategoryTotal[], limit = 7): ExpenseSlice[] {
  const shown = totals.length > limit ? totals.slice(0, limit - 1) : totals;
  const rest = totals.slice(shown.length);
  const slices = shown.map(({ category, ids, total }): ExpenseSlice => ({
    label: category.name.trim(),
    category,
    ids,
    total,
  }));
  if (rest.length > 0) {
    slices.push({
      label: `Pozostałe (${rest.length})`,
      category: null,
      ids: rest.flatMap(({ ids }) => ids),
      total: rest.reduce((sum, { total }) => sum + total, 0),
    });
  }
  return slices;
}

/** Wpis z przyszłą datą. */
export type PlannedRow = FlowRow & Pick<Transaction, "id" | "description">;

export interface Payment {
  key: string;
  date: string;
  title: string;
  category: Category;
  /** Ze znakiem: wydatek ujemny, wpływ dodatni. */
  amount: number;
}

// Zlecenia stałe i wpisy z przyszłą datą na jednej liście, od najbliższych.
// Zaległe terminy pomijamy: aplikacja wykonuje je zaraz po otwarciu.
export function upcomingPayments(
  occurrences: UpcomingOccurrence[],
  planned: PlannedRow[],
  categoryById: Categories,
  today: string
): Payment[] {
  return [
    ...occurrences.map((o) => ({ ...o, date: o.occurs_on, key: `${o.rule_id}:${o.occurs_on}` })),
    ...planned.map((row) => ({ ...row, key: row.id })),
  ]
    .flatMap((item): Payment[] => {
      const category = categoryOf(item, categoryById);
      if (!category || day(item) < today) return [];
      const sign = category.type === "przychod" ? 1 : -1;
      return [
        {
          key: item.key,
          date: day(item),
          title: item.description?.trim() || category.name.trim(),
          category,
          amount: sign * toGrosze(item.amount),
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Płatności (bez wpływów) od dziś do końca miesiąca. */
export const paymentsThisMonth = (payments: Payment[], today: string) =>
  payments.filter(({ date, amount }) => amount < 0 && date <= monthEnd(today));

/**
 * `empty` – nic zapisanego ani zaplanowanego, `noIncome` – same wydatki,
 * `short` – na dziś jest na plusie, ale nie wystarczy na zaplanowane płatności,
 * `over` – już na minusie, `overLimits` – zaplanowane płatności nie mieszczą się
 * w limitach albo limity już przekroczono, `savingShort` – nie wystarczy na plan
 * odkładania, `onTrack` – na koniec miesiąca coś zostanie.
 */
export type MonthState =
  | "empty"
  | "noIncome"
  | "onTrack"
  | "short"
  | "over"
  | "overLimits"
  | "savingShort";

/** To, co z limitów i celów wchodzi do obliczeń miesiąca. */
export interface MonthPlan extends LimitPlan {
  /** Odłożone w tym miesiącu; ujemne, gdy więcej z celów wróciło. */
  saved: number;
}

export interface MonthOutlook extends Flow, MonthPlan {
  state: MonthState;
  /** Przychody − wydatki − odłożone, do dziś. */
  left: number;
  /** Zaplanowane od dziś do końca miesiąca. */
  incoming: number;
  outgoing: number;
  /** Ile zostanie z przychodów na koniec miesiąca, gdy wszystko zaplanowane dojdzie do skutku. */
  balance: number;
  /** Ile jeszcze można wydać: mniejsza z kwot, które wynikają z limitów i z przychodów. */
  remaining: number;
  /** O `remaining` decydują limity, a nie przychody. */
  byLimits: boolean;
  /** Dni po dzisiejszym; ostatniego dnia miesiąca 0. */
  daysLeft: number;
  /** Ile wypada na dzień, w pełnych złotych; null, gdy nie ma czego dzielić. */
  perDay: number | null;
  /** Jaki procent przychodów już wydano; null bez przychodów. */
  usedPercent: number | null;
}

const NO_PLAN: MonthPlan = { spending: null, toSave: 0, saved: 0 };

export function monthOutlook(
  flow: Flow,
  payments: Payment[],
  today: string,
  { spending, toSave, saved }: MonthPlan = NO_PLAN
): MonthOutlook {
  const { income, expenses } = flow;
  const end = monthEnd(today);
  let incoming = 0;
  let outgoing = 0;
  for (const { date, amount } of payments) {
    if (date > end) continue;
    if (amount > 0) incoming += amount;
    else outgoing -= amount;
  }

  const left = income - expenses - saved;
  const balance = left + incoming - outgoing;
  // Z celów też przychodzą pieniądze do wydania.
  const hasIncome = income + incoming + Math.max(0, -saved) > 0;
  const inLimits = spending ? spending.limit - spending.used - spending.planned : null;

  // Limit nie może obiecać pieniędzy, których nie ma, a plan odkładania ma pierwszeństwo
  // przed wydawaniem. Bez przychodów (np. przed wypłatą) liczą się same limity.
  const fromIncome = balance - toSave;
  const byLimits = inLimits !== null && (!hasIncome || inLimits <= fromIncome);
  const remaining = byLimits ? inLimits : fromIncome;
  const daysLeft = daysBetween(today, end);
  const perDay = daysLeft > 0 ? Math.floor(remaining / daysLeft / 100) * 100 : 0;

  let state: MonthState;
  if (!hasIncome && !spending) state = expenses + outgoing + saved === 0 ? "empty" : "noIncome";
  else if (hasIncome && balance < 0) state = left >= 0 ? "short" : "over";
  else if (inLimits !== null && inLimits < 0) state = "overLimits";
  else if (remaining < 0) state = "savingShort";
  else state = "onTrack";

  return {
    income,
    expenses,
    state,
    left,
    incoming,
    outgoing,
    balance,
    remaining,
    byLimits,
    daysLeft,
    perDay: perDay > 0 ? perDay : null,
    usedPercent: income > 0 ? Math.round((expenses / income) * 100) : null,
    spending,
    toSave,
    saved,
  };
}

/** Bieżący tydzień, od poniedziałku. */
export function weekOf(today: string): string[] {
  const sinceMonday = (parseDateKey(today).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shift(today, { days: i - sinceMonday }));
}

/** „dziś”, „jutro”, „za 4 dni”. */
export function untilLabel(date: string, today: string) {
  const days = daysBetween(today, date);
  if (days <= 0) return "dziś";
  return days === 1 ? "jutro" : `za ${days} dni`;
}

/** „dziś”, „wczoraj”, a dalej „21 grudnia”; rok tylko spoza bieżącego. */
export function pastDayLabel(date: string, today: string) {
  const days = daysBetween(date.slice(0, 10), today);
  if (days === 0) return "dziś";
  return days === 1 ? "wczoraj" : longDate(date, today);
}

/** Nazwa miesiąca z daty albo z `RRRR-MM`, w mianowniku: „Grudzień”. */
export const monthName = (key: string) => MONTH_NAMES[Number(key.slice(5, 7)) - 1];

/** „Grudzień 2026”. */
export const monthAndYear = (key: string) => `${monthName(key)} ${key.slice(0, 4)}`;

/** Miesiąc w dopełniaczu: „grudnia”. */
export const monthGenitive = (date: string) =>
  DAY_MONTH.format(parseDateKey(date)).replace(/^\d+\s/, "");

const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const ZLOTY = 100;

/** Trzy równe, okrągłe kroki osi w pełnych złotych; ostatni mieści największą kwotę. */
export function axisTicks(max: number): number[] {
  const rough = Math.max(max / 3, ZLOTY);
  const scale = 10 ** Math.floor(Math.log10(rough));
  const step =
    STEPS.map((s) => s * scale).find((s) => s >= rough && s % ZLOTY === 0) ?? 10 * scale;
  return [step, 2 * step, 3 * step];
}
