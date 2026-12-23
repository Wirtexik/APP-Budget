// Lista Transakcji: wiersze wpisów, transferów i zwrotów razem (czysta logika).
// Transfer i zwrot stoją pod datą jak wpis, ale nie łączą się z niczym i nie wchodzą do
// sum: transfer nic nie kosztuje, a zwrot obniżył już swój wydatek. Skarbonka też do nich
// nie wchodzi, bo to odłożone pieniądze.

import { signedTotal, type EntryGroup } from "@/lib/entry-groups";
import type { SortKey } from "@/lib/filters";
import type { RefundRow } from "@/lib/refunds";
import type { TransferRow } from "@/lib/transfers";

export type HistoryRow = EntryGroup | TransferRow | RefundRow;

/** Kalendarz ma na liście także terminy stałych płatności (lib/calendar.ts). */
type AnyRow = { key: string };

export const isTransferRow = (row: AnyRow): row is TransferRow => "transfer" in row;
export const isRefundRow = (row: AnyRow): row is RefundRow => "refund" in row;
/** Tylko wpisy wchodzą do sum. */
export const isEntryRow = (row: AnyRow): row is EntryGroup => "entries" in row;

const ORDER: Record<SortKey, (a: HistoryRow, b: HistoryRow) => number> = {
  date_desc: (a, b) => b.date.localeCompare(a.date),
  date_asc: (a, b) => a.date.localeCompare(b.date),
  amount_desc: (a, b) => b.total - a.total,
  amount_asc: (a, b) => a.total - b.total,
};

// Sortowanie jest stabilne, więc w obrębie dnia zostaje kolejność wpisów,
// a pod nimi stoją zwroty i transfery.
export const mergeRows = (
  groups: EntryGroup[],
  others: (TransferRow | RefundRow)[],
  sort: SortKey | null
): HistoryRow[] => [...groups, ...others].sort(ORDER[sort ?? "date_desc"]);

export interface DaySection {
  date: string;
  /** Przychody − wydatki dnia, w groszach; null, gdy tego dnia ich nie było. */
  total: number | null;
  rows: HistoryRow[];
}

/** Wiersze pod nagłówkami dni, w kolejności, w jakiej przyszły. */
export function daySections(rows: HistoryRow[]): DaySection[] {
  const sections: DaySection[] = [];
  for (const row of rows) {
    let section = sections.at(-1);
    if (section?.date !== row.date) {
      section = { date: row.date, total: null, rows: [] };
      sections.push(section);
    }
    section.rows.push(row);
    if (isEntryRow(row) && row.type !== null) {
      section.total = (section.total ?? 0) + signedTotal(row);
    }
  }
  return sections;
}

export interface HistorySummary {
  /** Liczba pojedynczych wpisów. */
  entries: number;
  transfers: number;
  refunds: number;
  /** W groszach. */
  income: number;
  expenses: number;
}

export function summarize(rows: HistoryRow[]): HistorySummary {
  const summary: HistorySummary = {
    entries: 0,
    transfers: 0,
    refunds: 0,
    income: 0,
    expenses: 0,
  };
  for (const row of rows) {
    if (!isEntryRow(row)) {
      if (isTransferRow(row)) summary.transfers++;
      else summary.refunds++;
      continue;
    }
    summary.entries += row.entries.length;
    const signed = signedTotal(row);
    if (signed > 0) summary.income += signed;
    else summary.expenses -= signed;
  }
  return summary;
}
