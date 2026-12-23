"use client";

import { useState, type CSSProperties } from "react";

import { SPAN } from "@/components/glass/grid";
import { Glow } from "@/components/glass/glow";
import { Plot, PlotKey, PlotTable, barHeight } from "@/components/glass/plot";
import { Segmented } from "@/components/glass/segmented";
import { Tip } from "@/components/glass/tip";
import { axisTicks, type Flow } from "@/lib/dashboard";
import { money, signedMoney } from "@/lib/money";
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

/** Przychody i wydatki obok siebie, miesiąc po miesiącu. Bieżący: do dziś. */
export function MonthsChart({ index, months }: { index: number; months: MonthColumn[] }) {
  const [range, setRange] = useState<Range>("6");
  // Przy wejściu słupki czekają na kartę, po zmianie zakresu rosną od razu.
  const [changed, setChanged] = useState(false);

  const empty = months.every(({ income, expenses }) => income === 0 && expenses === 0);
  const shown = months.slice(-Number(range));
  const ticks = axisTicks(Math.max(...shown.flatMap((m) => [m.income, m.expenses])));
  const size = (amount: number) => barHeight(ticks, amount);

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
            <PlotKey className="bg-chart-income">Przychody</PlotKey>
            <PlotKey className="bg-chart-expense">Wydatki</PlotKey>
          </p>

          <Plot ticks={ticks} className="h-[230px]">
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
          </Plot>

          <PlotTable
            className="mt-[38px]"
            head={["Miesiąc", "Przychody", "Wydatki", "Zostało"]}
            rows={shown.map(({ key, label, income, expenses }) => ({
              key,
              label,
              cells: [money(income), money(expenses), signedMoney(income - expenses)],
            }))}
          />
        </>
      )}
    </section>
  );
}
