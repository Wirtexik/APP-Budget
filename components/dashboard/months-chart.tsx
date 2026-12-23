"use client";

import { useState, type CSSProperties } from "react";

import { SPAN } from "@/components/dashboard/grid";
import { Glow } from "@/components/glass/glow";
import { Segmented } from "@/components/glass/segmented";
import { Tip } from "@/components/glass/tip";
import { axisTicks, type Flow } from "@/lib/dashboard";
import { money, signedMoney, wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface MonthColumn extends Flow {
  key: string;
  /** „gru”. */
  short: string;
  /** „Grudzień 2026”. */
  label: string;
}

type Range = "3" | "6" | "12";

const RANGES: { value: Range; label: string }[] = [
  { value: "3", label: "3 mies." },
  { value: "6", label: "6 mies." },
  { value: "12", label: "12 mies." },
];

function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="flex items-center gap-[7px]">
      <span aria-hidden className={cn("size-2.5 rounded-[3px]", className)} />
      {children}
    </span>
  );
}

function Column({
  month: { label, short, income, expenses },
  size,
  index,
  delay,
  last,
}: {
  month: MonthColumn;
  /** Wysokość słupka dla kwoty. */
  size: (amount: number) => string;
  index: number;
  delay: string;
  last: boolean;
}) {
  const lines = [
    label,
    `Przychody: ${money(income)}`,
    `Wydatki: ${money(expenses)}`,
    `Zostało: ${signedMoney(income - expenses)}`,
  ];
  const bar = "bar w-[min(24px,30%)] rounded-t";
  const style = (amount: number, i: number) =>
    ({ height: size(amount), "--at": delay, "--i": i }) as CSSProperties;

  return (
    <li
      tabIndex={0}
      aria-label={lines.join(", ")}
      className="group/tip relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-xl hover:bg-white/40 focus-visible:bg-white/40"
    >
      <span aria-hidden className={cn(bar, "bg-chart-income")} style={style(income, index * 2)} />
      <span
        aria-hidden
        className={cn(bar, "bg-chart-expense")}
        style={style(expenses, index * 2 + 1)}
      />
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-full mt-2 text-center text-[13px]",
          last ? "font-semibold" : "text-ink-soft"
        )}
      >
        {short}
      </span>
      <Tip align={last ? "end" : "center"}>{lines.join("\n")}</Tip>
    </li>
  );
}

/** Te same liczby co na wykresie, z groszami. */
function MonthsTable({ months }: { months: MonthColumn[] }) {
  return (
    <details className="mt-[38px] text-sm">
      <summary className="w-fit cursor-pointer py-1.5 text-ink-soft">Pokaż jako tabelę</summary>
      <table className="mt-1 w-full text-right tabular-nums [&_td]:px-1 [&_td]:py-1.5 [&_th]:px-1 [&_th]:py-1.5 [&_th]:font-normal [&_tr]:border-b [&_tr]:border-ink-line">
        <thead className="text-ink-soft">
          <tr>
            <th className="text-left">Miesiąc</th>
            <th>Przychody</th>
            <th>Wydatki</th>
            <th>Zostało</th>
          </tr>
        </thead>
        <tbody>
          {months.map(({ key, label, income, expenses }) => (
            <tr key={key}>
              <th scope="row" className="text-left">
                {label}
              </th>
              <td>{money(income)}</td>
              <td>{money(expenses)}</td>
              <td>{signedMoney(income - expenses)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Przychody i wydatki obok siebie, miesiąc po miesiącu. Bieżący: do dziś. */
export function MonthsChart({ index, months }: { index: number; months: MonthColumn[] }) {
  const [range, setRange] = useState<Range>("6");
  // Przy wejściu słupki czekają na kartę, po zmianie zakresu rosną od razu.
  const [changed, setChanged] = useState(false);

  const empty = months.every(({ income, expenses }) => income === 0 && expenses === 0);
  const shown = months.slice(-Number(range));
  const ticks = axisTicks(Math.max(...shown.flatMap((m) => [m.income, m.expenses])));
  const size = (amount: number) => `${(amount / ticks[ticks.length - 1]) * 100}%`;

  return (
    <section
      className={cn(SPAN.wide, "rise glow-card glass-card rounded-[26px] p-5")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <header className="mb-3.5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.01em]">Przychody i wydatki</h2>
          <p className="text-sm text-ink-soft">W zł, miesiąc po miesiącu</p>
        </div>
        {!empty && (
          <Segmented
            label="Zakres"
            options={RANGES}
            value={range}
            onChange={(value) => {
              setChanged(true);
              setRange(value);
            }}
          />
        )}
      </header>

      {empty ? (
        <p className="grid h-[230px] place-content-center text-center text-[15px] text-ink-soft">
          Porównanie miesięcy pojawi się po pierwszych wpisach.
        </p>
      ) : (
        <>
          <p className="mb-[18px] flex gap-[18px] text-sm text-ink-soft">
            <Key className="bg-chart-income">Przychody</Key>
            <Key className="bg-chart-expense">Wydatki</Key>
          </p>

          <div className="relative ml-14 h-[230px] border-b border-ink-line">
            {ticks.map((tick) => (
              <span
                key={tick}
                aria-hidden
                className="absolute inset-x-0 border-t border-ink-line"
                style={{ bottom: size(tick) }}
              >
                <span className="absolute -top-[7px] -left-14 text-[13px] leading-none text-ink-soft tabular-nums">
                  {wholeZloty(tick)}
                </span>
              </span>
            ))}
            {/* Nowy zakres to nowe słupki, więc animacja wzrostu gra od początku. */}
            <ul key={range} aria-label="Miesiące" className="absolute inset-0 flex">
              {shown.map((month, i) => (
                <Column
                  key={month.key}
                  month={month}
                  size={size}
                  index={i}
                  delay={changed ? "0s" : "0.7s"}
                  last={i === shown.length - 1}
                />
              ))}
            </ul>
          </div>

          <MonthsTable months={shown} />
        </>
      )}
    </section>
  );
}
