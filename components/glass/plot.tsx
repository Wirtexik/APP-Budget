import type { ReactNode } from "react";

import { wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

// Części wspólne wykresów słupkowych: oś, opis kolorów i tabela z tymi samymi liczbami.

/** Wysokość słupka dla kwoty, w procentach osi. */
export const barHeight = (ticks: number[], amount: number) =>
  `${(amount / ticks[ticks.length - 1]) * 100}%`;

export function PlotKey({ className, children }: { className: string; children: string }) {
  return (
    <span className="flex items-center gap-[7px]">
      <span aria-hidden className={cn("size-2.5 rounded-[3px]", className)} />
      {children}
    </span>
  );
}

/** Oś z podpisami kwot. Wysokość podaje `className`, a podpisy słupków stoją pod nią. */
export function Plot({
  ticks,
  className,
  children,
}: {
  ticks: number[];
  className: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative ml-14 border-b border-ink-line", className)}>
      {ticks.map((tick) => (
        <span
          key={tick}
          aria-hidden
          className="absolute inset-x-0 border-t border-ink-line"
          style={{ bottom: barHeight(ticks, tick) }}
        >
          <span className="absolute -top-[7px] -left-14 text-[13px] leading-none text-ink-soft tabular-nums">
            {wholeZloty(tick)}
          </span>
        </span>
      ))}
      {children}
    </div>
  );
}

export interface PlotTableRow {
  key: string;
  label: string;
  cells: string[];
}

/** Te same liczby co na wykresie; `head` zaczyna się od nazwy pierwszej kolumny. */
export function PlotTable({
  className,
  head: [first, ...columns],
  rows,
}: {
  className: string;
  head: string[];
  rows: PlotTableRow[];
}) {
  return (
    <details className={cn("text-sm", className)}>
      <summary className="w-fit cursor-pointer py-1.5 text-ink-soft">Pokaż jako tabelę</summary>
      <table className="mt-1 w-full text-right tabular-nums [&_td]:px-1 [&_td]:py-1.5 [&_th]:px-1 [&_th]:py-1.5 [&_th]:font-normal [&_tr]:border-b [&_tr]:border-ink-line">
        <thead className="text-ink-soft">
          <tr>
            <th className="text-left">{first}</th>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, cells }) => (
            <tr key={key}>
              <th scope="row" className="text-left">
                {label}
              </th>
              {cells.map((cell, i) => (
                <td key={columns[i]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
