import "server-only";

import { isYear, spanDays, type Span } from "@/lib/analytics";
import type { Category, Entry } from "@/lib/budget";
import { monthOf, shiftMonth, type BalanceSource } from "@/lib/calendar";
import type { Payment } from "@/lib/dashboard";
import type { GoalChange } from "@/lib/goals";
import { loadBalanceSource } from "@/lib/server/calendar";
import { loadCategories } from "@/lib/server/categories";
import { loadPayments } from "@/lib/server/dashboard";
import { loadEntries } from "@/lib/server/entries";
import { loadGoals } from "@/lib/server/goals";
import type { ServerSession } from "@/lib/server/session";

// Dane Analityki. Wszystkie karty liczą się z jednej listy wpisów (lib/analytics.ts i obok).

/** Tyle miesięcy wstecz sięga trend kategorii i porównanie z podobnymi wydatkami. */
const HISTORY_MONTHS = 12;

export interface ReportResult {
  error: string | null;
  categories: Category[];
  /** Oglądany okres i to, z czym się go porównuje; od najnowszych, bez przyszłych. */
  entries: Entry[];
  /** Wpłaty na cele i wypłaty z nich, razem ze skarbonką. */
  changes: GoalChange[];
}

export async function loadReport(
  session: ServerSession,
  span: Span,
  today: string
): Promise<ReportResult> {
  // Mapa dni pokazuje cały rok także przy miesiącu.
  const { from, until } = spanDays(span.slice(0, 4), today);
  const first = isYear(span) ? from : `${shiftMonth(span, -HISTORY_MONTHS)}-01`;
  const [known, loaded, saved] = await Promise.all([
    loadCategories(session),
    loadEntries(session, first, until),
    loadGoals(session, today),
  ]);
  return {
    error: known.error ?? loaded.error ?? saved.error,
    categories: known.categories,
    entries: loaded.entries,
    changes: saved.changes,
  };
}

export interface MonthMoneyResult {
  error: string | null;
  /** Salda dni, te same co w Kalendarzu. */
  source: BalanceSource | null;
  /** Płatności przed nami, potrzebne do ostrzeżenia o limitach; w minionym miesiącu puste. */
  payments: Payment[];
}

const NO_PAYMENTS = { error: null, payments: [] };

/** Pieniądze na kontach w miesiącu: do prognozy albo stanu na jego koniec. */
export async function loadMonthMoney(
  session: ServerSession,
  month: string,
  today: string
): Promise<MonthMoneyResult> {
  const [{ error, source }, upcoming] = await Promise.all([
    loadBalanceSource(session, month, today),
    month === monthOf(today) ? loadPayments(session, today) : NO_PAYMENTS,
  ]);
  return { error: error ?? upcoming.error, source, payments: upcoming.payments };
}
