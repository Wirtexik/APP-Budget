// Lista Transakcji: wiersze wpisów i transferów razem (czysta logika). Transfer
// stoi pod datą jak wpis, ale nie łączy się z niczym i nie wchodzi do sum.

import { signedTotal, type EntryGroup } from "@/lib/entry-groups";
import type { SortKey } from "@/lib/filters";
import type { TransferRow } from "@/lib/transfers";

export type HistoryRow = EntryGroup | TransferRow;

export const isTransferRow = (row: HistoryRow): row is TransferRow => "transfer" in row;

const ORDER: Record<SortKey, (a: HistoryRow, b: HistoryRow) => number> = {
  date_desc: (a, b) => b.date.localeCompare(a.date),
  date_asc: (a, b) => a.date.localeCompare(b.date),
  amount_desc: (a, b) => b.total - a.total,
  amount_asc: (a, b) => a.total - b.total,
};

// Sortowanie jest stabilne, więc w obrębie dnia zostaje kolejność wpisów,
// a transfery stoją pod nimi.
export const mergeRows = (
  groups: EntryGroup[],
  transfers: TransferRow[],
  sort: SortKey | null
): HistoryRow[] => [...groups, ...transfers].sort(ORDER[sort ?? "date_desc"]);

export interface DaySection {
  date: string;
  /** Przychody − wydatki dnia, w groszach; null, gdy tego dnia były same transfery. */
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
    if (!isTransferRow(row)) section.total = (section.total ?? 0) + signedTotal(row);
  }
  return sections;
}

export interface HistorySummary {
  /** Liczba pojedynczych wpisów. */
  entries: number;
  transfers: number;
  /** W groszach. */
  income: number;
  expenses: number;
}

export function summarize(rows: HistoryRow[]): HistorySummary {
  const summary: HistorySummary = { entries: 0, transfers: 0, income: 0, expenses: 0 };
  for (const row of rows) {
    if (isTransferRow(row)) {
      summary.transfers++;
      continue;
    }
    summary.entries += row.entries.length;
    const signed = signedTotal(row);
    if (signed > 0) summary.income += signed;
    else summary.expenses -= signed;
  }
  return summary;
}
