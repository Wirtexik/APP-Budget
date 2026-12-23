// Mapa dni (czysta logika): cały rok w kratkach, tydzień w kolumnie. Im ciemniejsza kratka, tym
// więcej wydane tego dnia. Bez stałych płatności, bo czynsz przykryłby całą resztę. Kwoty
// w groszach.

import {
  expensesIn,
  firstFullMonth,
  firstRecorded,
  withoutRules,
  type ReportRow,
} from "@/lib/analytics";
import { dateKey, toGrosze, type Category, type Id } from "@/lib/budget";

/**
 * Suma każdego dnia roku, od 1 stycznia. null ma dzień, o którym aplikacja nic nie wie: jeszcze go
 * nie było albo jest sprzed pierwszego wpisu.
 */
export function dayTotals(
  rows: ReportRow[],
  categoryById: Map<Id, Category>,
  year: string,
  today: string
): (number | null)[] {
  const dates = daysOfYear(year);
  const sums = new Map<string, number>();
  for (const row of withoutRules(expensesIn(rows, categoryById, dates[0], today))) {
    const date = row.date.slice(0, 10);
    sums.set(date, (sums.get(date) ?? 0) + toGrosze(row.amount));
  }
  const first = firstRecorded(rows.filter(({ date }) => date >= dates[0]));
  if (first === null) return dates.map(() => null);
  // Pierwsze dni stycznia bez zakupów to nie luka w zapiskach.
  const since = firstFullMonth(first) === `${year}-01` ? dates[0] : first;
  return dates.map((date) => (date < since || date > today ? null : (sums.get(date) ?? 0)));
}

export function daysOfYear(year: string): string[] {
  const dates: string[] = [];
  for (const day = new Date(Number(year), 0, 1); day.getFullYear() === Number(year); day.setDate(day.getDate() + 1)) {
    dates.push(dateKey(day));
  }
  return dates;
}

export interface MapDay {
  date: string;
  /** Miejsce w siatce, od zera: kolumna to tydzień, a wiersz dzień tygodnia od poniedziałku. */
  week: number;
  weekday: number;
  total: number | null;
  /** 0 to dzień bez wydatków, 5 najciemniejszy. */
  shade: number;
}

export interface DayMap {
  days: MapDay[];
  weeks: number;
  /** Kolumna, nad którą stoi nazwa każdego z miesięcy. */
  months: number[];
}

/** Ile dni z wydatkami jest jaśniejszych od kolejnych odcieni: najciemniejszy mają 3 na 100. */
const SHADES = [0.5, 0.75, 0.9, 0.97];

/** Układa sumy z `dayTotals` w siatkę. Odcienie zależą od zwykłych wydatków tej osoby. */
export function dayMap(year: string, totals: (number | null)[]): DayMap {
  const offset = (new Date(Number(year), 0, 1).getDay() + 6) % 7;
  const spent = totals.flatMap((total) => total || []).sort((a, b) => a - b);
  const steps = SHADES.map((part) => spent[Math.floor(part * spent.length)]);
  const months: number[] = [];

  const days = daysOfYear(year).map((date, i): MapDay => {
    const total = totals[i] ?? null;
    const week = Math.floor((i + offset) / 7);
    const weekday = (i + offset) % 7;
    // Miesiąc, który zaczyna się w środku tygodnia, ma nazwę nad pierwszą pełną kolumną.
    if (date.endsWith("-01")) months.push(week + (weekday > 0 && i > 0 ? 1 : 0));
    return {
      date,
      week,
      weekday,
      total,
      shade: total ? 1 + steps.filter((step) => total > step).length : 0,
    };
  });
  return { days, weeks: days[days.length - 1].week + 1, months };
}

const WEEKDAYS = ["poniedziałki", "wtorki", "środy", "czwartki", "piątki", "soboty", "niedziele"];
/** Z krótszego czasu wychodziłby przypadek, a nie zwyczaj. */
export const MIN_HABIT_DAYS = 56;
/** O tyle dzień musi być ciemniejszy od średniej. */
const BUSY_FACTOR = 1.3;

/**
 * „w soboty i niedziele”: dni tygodnia, w które wydaje się najwięcej, albo null, gdy żaden się nie
 * wyróżnia. Liczy się odcień, a nie kwota, więc jeden duży zakup we wtorek nic nie zmienia.
 */
export function busiestWeekdays({ days }: DayMap): string | null {
  const known = days.filter(({ total }) => total !== null);
  if (known.length < MIN_HABIT_DAYS) return null;
  const average = (list: MapDay[]) =>
    list.reduce((sum, { shade }) => sum + shade, 0) / Math.max(1, list.length);
  const usual = average(known);
  const busy = WEEKDAYS.map((name, weekday) => ({
    name,
    weekday,
    shade: average(known.filter((day) => day.weekday === weekday)),
  }))
    .filter(({ shade }) => usual > 0 && shade >= BUSY_FACTOR * usual)
    .sort((a, b) => b.shade - a.shade)
    .slice(0, 2)
    .sort((a, b) => a.weekday - b.weekday);
  if (busy.length === 0) return null;
  // „we wtorki”, a przed każdym innym dniem samo „w”.
  return `${busy[0].weekday === 1 ? "we" : "w"} ${busy.map(({ name }) => name).join(" i ")}`;
}
