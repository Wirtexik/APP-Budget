// Kalendarz (czysta logika): dni miesiąca, co jest w każdym z nich i saldo na jego koniec.
// Do dziś saldo liczy się wstecz od dzisiejszego, a od jutra dochodzi do niego to, co jest
// zaplanowane: terminy stałych płatności i wpisy z przyszłą datą. Kwoty w groszach.
// Pobieranie: lib/server/calendar.ts.

import { findAccount, type Account, type EntryFlow, type TotalChange } from "@/lib/accounts";
import {
  categoryOf,
  dateKey,
  fromGrosze,
  paidAmount,
  parseDateKey,
  shiftDay,
  toGrosze,
  type Category,
  type Id,
} from "@/lib/budget";
import { daysBetween, weekOf } from "@/lib/dashboard";
import { isSaving } from "@/lib/categories";
import { fixedDayReason } from "@/lib/day-move";
import { groupTitle, type EntryGroup } from "@/lib/entry-groups";
import { isId } from "@/lib/entry-input";
import { isEntryRow, isRefundRow, isTransferRow, type HistoryRow } from "@/lib/history-rows";
import { shortMoney } from "@/lib/money";
import type { UpcomingOccurrence } from "@/lib/recurring";
import { pluralPayments, ruleTitle, yearAhead, type NamedRule, type Rule } from "@/lib/recurring-plan";
import { refundTitle } from "@/lib/refunds";

type Categories = Map<Id, Category>;

/** To, co jest w adresie. */
export interface CalendarQuery {
  /** `RRRR-MM`. */
  month: string;
  /** Jedno konto; null = wszystkie. */
  accountId: Id | null;
}

const PATH = "/kalendarz";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Wcześniejszych wpisów nikt nie ma, a adres mógłby wskazać dowolny rok. */
const FIRST_MONTH = "2000-01";

export const isMonthKey = (value: string) => MONTH.test(value);

export const monthOf = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, by: number) {
  const first = parseDateKey(`${month}-01`);
  return monthOf(dateKey(new Date(first.getFullYear(), first.getMonth() + by, 1)));
}

/** Pełne tygodnie od poniedziałku, które obejmują cały miesiąc. */
export function monthGrid(month: string): string[] {
  const [start] = weekOf(`${month}-01`);
  const lastDay = shiftDay(`${shiftMonth(month, 1)}-01`, -1);
  const [end] = weekOf(lastDay).slice(-1);
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => shiftDay(start, i));
}

/** Terminy stałych płatności znamy na rok, więc dalej saldo byłoby zmyślone. */
export function canShowMonth(month: string, today: string) {
  const [last] = monthGrid(month).slice(-1);
  return month >= FIRST_MONTH && last <= yearAhead(today);
}

/** Np. `?miesiac=2027-01&konto=…`. Błędny albo zbyt daleki miesiąc to bieżący. */
export function calendarQuery(
  params: Pick<URLSearchParams, "get">,
  today: string
): CalendarQuery {
  const month = params.get("miesiac") ?? "";
  const accountId = params.get("konto");
  return {
    month: isMonthKey(month) && canShowMonth(month, today) ? month : monthOf(today),
    accountId: isId(accountId) ? accountId : null,
  };
}

/** Bieżący miesiąc i wszystkie konta nie trafiają do adresu. */
export function calendarHref({ month, accountId }: CalendarQuery, today: string) {
  const params = new URLSearchParams();
  if (month !== monthOf(today)) params.set("miesiac", month);
  if (accountId) params.set("konto", accountId);
  const search = params.toString();
  return search ? `${PATH}?${search}` : PATH;
}

/** Termin stałej płatności, który dopiero będzie; wpis powstanie z niego sam. */
export interface TermRow {
  key: string;
  date: string;
  /** Zawsze dodatnia. */
  total: number;
  term: NamedRule;
  /** Najbliższy termin tej płatności: tylko jego można zapisać wcześniej. */
  nearest: boolean;
}

export type CalendarRow = HistoryRow | TermRow;

export const isTermRow = (row: CalendarRow): row is TermRow => "term" in row;

/** Terminy od dziś do podanego dnia. Zaległe pomijamy: aplikacja zaraz zamieni je we wpisy. */
export function termRows(
  rules: Rule[],
  occurrences: UpcomingOccurrence[],
  categoryById: Categories,
  today: string,
  until: string
): TermRow[] {
  const ruleById = new Map(rules.map((rule) => [rule.id, rule]));
  return occurrences.flatMap(({ rule_id, occurs_on: date, amount }): TermRow[] => {
    const rule = ruleById.get(rule_id);
    if (!rule || date < today || date > until) return [];
    const category = categoryOf(rule, categoryById);
    return [
      {
        key: `${rule_id}:${date}`,
        date,
        total: toGrosze(amount),
        term: { rule, category, title: ruleTitle(rule.description, category) },
        nearest: rule.next_run_date?.slice(0, 10) === date,
      },
    ];
  });
}

/** Termin jako zmiana salda. Dzisiejszy nie jest jeszcze wpisem, więc zmieni dopiero jutrzejsze. */
export const termFlow = ({ date, total, term: { rule } }: TermRow, today: string): EntryFlow => ({
  amount: fromGrosze(total),
  refunded: 0,
  date: date > today ? date : shiftDay(today, 1),
  category_id: rule.category_id,
  account_id: rule.account_id,
});

/** Skąd biorą się salda dni. */
export interface BalanceSource {
  today: string;
  /** Ile jest na kontach dziś. */
  total: number;
  /** Wszystko, co zmienia tę kwotę między pokazywanymi dniami a dniem dzisiejszym. */
  changes: TotalChange[];
  /** Od tego dnia aplikacja zna saldo; wcześniejsze byłoby zmyślone. */
  knownFrom: string;
}

const balanceOn = (day: string, { today, total, changes }: BalanceSource) =>
  changes.reduce((sum, { date, amount }) => {
    if (date > today) return date <= day ? sum + amount : sum;
    return date > day ? sum - amount : sum;
  }, total);

export interface CalendarDay {
  date: string;
  /** Na koniec dnia, a od jutra przewidywane; null, gdy aplikacja go nie zna. */
  balance: number | null;
  rows: CalendarRow[];
}

/** Ile przeszło przez konto. Zwrot przyszedł innego dnia, więc wydatek liczy się tu w całości. */
export const movedAmount = (row: CalendarRow) =>
  isEntryRow(row) ? row.entries.reduce((sum, entry) => sum + paidAmount(entry), 0) : row.total;

// Od największej kwoty, a pod wpisami i płatnościami transfery i zwroty: w kratce mieszczą
// się tylko pierwsze wiersze.
const place = (row: CalendarRow) => (isEntryRow(row) || isTermRow(row) ? 0 : 1);
const inOrder = (rows: CalendarRow[]) =>
  [...rows].sort((a, b) => place(a) - place(b) || movedAmount(b) - movedAmount(a));

export function calendarDays(
  dates: string[],
  rows: CalendarRow[],
  source: BalanceSource
): CalendarDay[] {
  return dates.map((date) => ({
    date,
    balance: date < source.knownFrom ? null : balanceOn(date, source),
    rows: inOrder(rows.filter((row) => row.date === date)),
  }));
}

/**
 * Wpisy na nowym dniu, zanim potwierdzi to serwer; salda policzy dopiero on. Liczą się wpisy,
 * a nie klucz wiersza: na nowym dniu mogły połączyć się z takimi samymi.
 */
export function withMoved(days: CalendarDay[], moved: EntryGroup, to: string): CalendarDay[] {
  const ids = new Set(moved.entries.map(({ id }) => id));
  const without = (row: CalendarRow): CalendarRow[] => {
    if (!isEntryRow(row) || !row.entries.some(({ id }) => ids.has(id))) return [row];
    const entries = row.entries.filter(({ id }) => !ids.has(id));
    const total = entries.reduce((sum, { amount }) => sum + toGrosze(amount), 0);
    return entries.length > 0 ? [{ ...row, entries, total }] : [];
  };
  const placed: EntryGroup = {
    ...moved,
    key: `przeniesione:${moved.key}`,
    date: to,
    entries: moved.entries.map((entry) => ({ ...entry, date: to })),
  };
  return days.map((day) => {
    const rows = day.rows.flatMap(without);
    return { ...day, rows: day.date === to ? inOrder([...rows, placed]) : rows };
  });
}

/** Jeszcze się nie wydarzyło. */
export const isPlanned = (row: CalendarRow, today: string) => isTermRow(row) || row.date > today;

const categoryOfRow = (row: EntryGroup | TermRow, categoryById: Categories) =>
  isTermRow(row) ? row.term.category : categoryOf(row.entries[0], categoryById);

/** Czy wiersz da się przeciągnąć na inny dzień: tylko wpisy, i to nie wszystkie. */
export const canMove = (row: CalendarRow, categoryById: Categories): row is EntryGroup =>
  isEntryRow(row) &&
  row.entries.every((entry) => !fixedDayReason(entry, categoryOfRow(row, categoryById)));

/** Wiersz w skrócie, na miarę kratki dnia. */
export interface DayChip {
  title: string;
  /** Ile takich samych wpisów. */
  count: number;
  amount: number;
  /** Pieniądze przychodzą, więc przy kwocie stoi plus. */
  incoming: boolean;
}

/**
 * `account` – wybrane konto. Dla niego transfer ma kierunek i nazwę drugiego konta, a bez
 * niego nazwę ma tylko cel, na który odkładamy albo z którego wypłacamy.
 */
export function chipOf(
  row: CalendarRow,
  categoryById: Categories,
  accounts: Account[],
  account: Account | null = null
): DayChip {
  const chip = { count: 1, amount: movedAmount(row) };
  if (isRefundRow(row)) return { ...chip, title: refundTitle(row.refund), incoming: true };
  if (isTransferRow(row)) {
    const { goal, goal_out, from_account_id: from, to_account_id: to } = row.transfer;
    const incoming = from !== to && to === account?.id;
    if (goal) return { ...chip, title: `${goal_out ? "←" : "→"} ${goal.name}`, incoming };
    const other = account && findAccount(accounts, incoming ? from : to)?.name;
    return { ...chip, title: other ? `${incoming ? "←" : "→"} ${other}` : "Transfer", incoming };
  }
  const category = categoryOfRow(row, categoryById);
  const incoming = category?.type === "przychod";
  return isTermRow(row)
    ? { ...chip, title: row.term.title, incoming }
    : { ...chip, title: groupTitle(row, category), count: row.entries.length, incoming };
}

/** Kolor kropki, która na telefonie zastępuje nazwę i kwotę w kratce. */
export type DotKind = "expense" | "income" | "moved" | "planned";

/** Transfer, zwrot i skarbonka to nie wydatek ani przychód, więc mają wspólną, szarą kropkę. */
export function dotOf(row: CalendarRow, today: string, categoryById: Categories): DotKind {
  if (isPlanned(row, today)) return "planned";
  if (isTransferRow(row) || isRefundRow(row)) return "moved";
  const category = categoryOfRow(row, categoryById);
  if (isSaving(category)) return "moved";
  return category?.type === "przychod" ? "income" : "expense";
}

/** Płatności (bez wpływów), które dopiero będą: od dziś do końca miesiąca. */
export function plannedPayments(
  days: CalendarDay[],
  { month, today, categoryById }: { month: string; today: string; categoryById: Categories }
) {
  const sum = { count: 0, total: 0 };
  for (const { date, rows } of days) {
    if (monthOf(date) !== month) continue;
    for (const row of rows) {
      if (!isPlanned(row, today) || !(isEntryRow(row) || isTermRow(row))) continue;
      if (categoryOfRow(row, categoryById)?.type !== "wydatek") continue;
      sum.count += isEntryRow(row) ? row.entries.length : 1;
      sum.total += movedAmount(row);
    }
  }
  return sum;
}

/** Zdanie pod tytułem widoku; null dla miesiąca, który już minął. */
export function plannedSentence(
  { count, total }: { count: number; total: number },
  month: string,
  today: string
): string | null {
  const current = monthOf(today);
  if (month < current) return null;
  if (count === 0) {
    return `${month === current ? "Do końca miesiąca" : "Na ten miesiąc"} nic nie jest zaplanowane`;
  }
  const payments = `${count} ${pluralPayments(count)} na ${shortMoney(total)}`;
  return month === current
    ? `Przed Tobą ${payments} do końca miesiąca`
    : `Zaplanowane: ${payments}`;
}

/** Podpis nad kwotą w panelu dnia. */
export function balanceLabel(date: string, today: string) {
  if (date === today) return "Saldo dziś";
  return date > today ? "Przewidywane saldo" : "Saldo na koniec dnia";
}

/** Dzień wybrany na początku: dziś, a w innym miesiącu pierwszy. */
export const firstPicked = (month: string, today: string) =>
  month === monthOf(today) ? today : `${month}-01`;

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** Dzień po naciśnięciu strzałki, Home albo End; null, gdy klawisz nic tu nie robi. */
export function dayAfterKey(dates: string[], picked: string, key: string): string | null {
  const index = dates.indexOf(picked);
  const monday = index - (index % 7);
  if (key === "Home") return dates[monday] ?? null;
  if (key === "End") return dates[monday + 6] ?? null;
  return key in STEPS ? (dates[index + STEPS[key]] ?? null) : null;
}
