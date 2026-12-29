// Prognoza końca miesiąca (czysta logika): dzisiejsze saldo, to, co jest już zaplanowane,
// i zwykłe wydatki. Kalendarz pokazuje tylko zaplanowane, więc jego kwota na koniec miesiąca
// jest inna. Kwoty w groszach.
//
// Zwykłe wydatki to typowy tydzień, czyli mediana, a nie średnia: jeden duży zakup jej nie
// rusza. W symulacji losowych budżetów mediana myliła się prawie o połowę mniej niż średnia, także
// gdy wpisy były uzupełniane raz w tygodniu.

import type { TotalChange } from "@/lib/accounts";
import { median, withoutRules, type Recorded, type ReportRow } from "@/lib/analytics";
import { categoryOf, toGrosze, type Category, type Id } from "@/lib/budget";
import type { CalendarDay } from "@/lib/calendar";
import { daysBetween } from "@/lib/dashboard";
import { normalizeText } from "@/lib/filters";
import { limitPlan, type LimitStatus } from "@/lib/limits";

const WEEK = 7;
/** Tyle tygodni wstecz; dawniejsze zwyczaje mogły się już zmienić. */
const MAX_WEEKS = 13;
/** Od trzech tygodni wiadomo, który jest typowy; wcześniej liczy się średnia z dni. */
const TYPICAL_WEEKS = 3;
/** Z mniejszej liczby zakupów nie da się nic wywnioskować. */
const MIN_PURCHASES = 5;
/** Tańszy zakup może być zwykłymi zakupami dużej rodziny, a nie jednorazowym wydatkiem. */
const ONE_OFF = 800_00;

export interface DailySpending {
  /** W pełnych złotych, bo tak stoi na karcie i z tego liczy się suma. */
  perDay: number;
  /** Policzone z pierwszych tygodni, więc jeszcze niedokładnie. */
  early: boolean;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Największa zwykła kwota. Duży zakup, droższy niż wszystkie tańsze razem (lodówka, laptop), jest
 * jednorazowy i w pierwszych tygodniach zawyżyłby prognozę kilka razy.
 */
function largestUsual(amounts: number[]) {
  const sorted = [...amounts].sort((a, b) => b - a);
  let cheaper = sum(sorted);
  let first = 0;
  for (let i = 0; i < sorted.length - MIN_PURCHASES; i++) {
    cheaper -= sorted[i];
    if (sorted[i] >= ONE_OFF && sorted[i] > cheaper) first = i + 1;
  }
  return sorted[first] ?? 0;
}

/**
 * Ile zwykle wydaje się na dzień, bez stałych płatności. `expenses` to same wydatki; liczą się
 * do dnia ostatniego wpisu, bo kto uzupełnia budżet raz w tygodniu, ma ostatnie dni puste.
 * null, gdy wpisów jest jeszcze za mało.
 */
export function dailySpending(
  expenses: ReportRow[],
  recorded: Recorded | null
): DailySpending | null {
  if (!recorded) return null;
  const { since, last } = recorded;
  const days = Math.min(daysBetween(since, last) + 1, MAX_WEEKS * WEEK);
  if (days < WEEK) return null;

  const bought = withoutRules(expenses)
    .map((row) => ({ amount: toGrosze(row.amount), ago: daysBetween(row.date.slice(0, 10), last) }))
    .filter(({ ago }) => ago >= 0 && ago < days);
  const limit = largestUsual(bought.map(({ amount }) => amount));
  const usual = bought.filter(({ amount }) => amount <= limit);
  if (usual.length < MIN_PURCHASES) return null;

  const weeks = Array.from({ length: Math.floor(days / WEEK) }, () => 0);
  for (const { amount, ago } of usual) {
    const week = Math.floor(ago / WEEK);
    if (week < weeks.length) weeks[week] += amount;
  }
  const early = weeks.length < TYPICAL_WEEKS;
  const perDay = early ? sum(usual.map(({ amount }) => amount)) / days : median(weeks) / WEEK;
  return { perDay: Math.round(perDay / 100) * 100, early };
}

export interface BalancePoint {
  date: string;
  /** null, gdy aplikacja nie zna salda z tego dnia. */
  amount: number | null;
}

export interface Forecast {
  /** Dni miesiąca: do dziś prawdziwe salda, dalej prognoza. */
  points: BalancePoint[];
  today: number;
  /** Suma na kontach ostatniego dnia miesiąca. */
  end: number;
  /** Zaplanowane od jutra. */
  incoming: number;
  outgoing: number;
  daysLeft: number;
  daily: DailySpending | null;
  /** Zwykłe wydatki od jutra do końca miesiąca. */
  usual: number;
}

/**
 * `days` – dni miesiąca z saldami z Kalendarza, `ahead` – to, z czego składają się ich
 * przyszłe zmiany.
 */
export function monthForecast(
  days: CalendarDay[],
  ahead: TotalChange[],
  daily: DailySpending | null,
  today: string
): Forecast {
  const perDay = daily?.perDay ?? 0;
  const points = days.map(({ date, balance }): BalancePoint => ({
    date,
    amount: balance === null ? null : balance - perDay * Math.max(0, daysBetween(today, date)),
  }));
  const last = days[days.length - 1].date;
  const planned = ahead.filter(({ date }) => date > today && date <= last);
  const daysLeft = daysBetween(today, last);
  return {
    points,
    today: days.find(({ date }) => date === today)?.balance ?? 0,
    end: points[points.length - 1].amount ?? 0,
    incoming: sum(planned.map(({ amount }) => Math.max(0, amount))),
    outgoing: sum(planned.map(({ amount }) => Math.max(0, -amount))),
    daysLeft,
    daily,
    usual: perDay * daysLeft,
  };
}

/**
 * O ile wydatki w kategoriach z limitem przekroczą te limity do końca miesiąca; 0, gdy się
 * zmieszczą. Zwykłe wydatki liczą się tu tylko z tych kategorii.
 */
export function limitsOverrun(
  statuses: LimitStatus[],
  expenses: ReportRow[],
  categoryById: Map<Id, Category>,
  recorded: Recorded | null,
  daysLeft: number
) {
  const { spending } = limitPlan(statuses);
  if (!spending) return 0;
  // Stare duplikaty nazwy mają wspólny limit.
  const limited = new Set(statuses.map(({ category }) => normalizeText(category.name)));
  const daily = dailySpending(
    expenses.filter((row) => limited.has(normalizeText(categoryOf(row, categoryById)?.name ?? ""))),
    recorded
  );
  const total = spending.used + spending.planned + (daily?.perDay ?? 0) * daysLeft;
  return Math.max(0, total - spending.limit);
}

/** Prognoza to nie wyciąg z banku: „ok. 23 280 zł”. */
export const roughly = (grosze: number) => Math.round(grosze / 1000) * 1000;
