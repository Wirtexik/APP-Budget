import type { CSSProperties } from "react";
import Link from "next/link";

import { Plot, PlotKey, PlotTable, barHeight } from "@/components/glass/plot";
import { Tip } from "@/components/glass/tip";
import { spanHref, type YearMonth } from "@/lib/analytics";
import { monthOf } from "@/lib/calendar";
import { axisTicks, monthAndYear, monthName } from "@/lib/dashboard";
import { money, signedMoney, signedZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

const BAR = "bar w-[min(24px,30%)] rounded-t";
const LABEL = "absolute inset-x-0 top-full mt-2 text-center text-[13px]";

/** Przychody i wydatki miesiąc po miesiącu; kliknięcie otwiera raport miesiąca. */
export function YearChart({ months, today }: { months: YearMonth[]; today: string }) {
  const ticks = axisTicks(Math.max(...months.flatMap((m) => [m.income, m.expenses])));
  const shown = months.filter(({ known }) => known);

  return (
    <>
      <p className="mt-3 flex gap-[18px] text-sm text-ink-soft">
        <PlotKey className="bg-chart-income">Przychody</PlotKey>
        <PlotKey className="bg-chart-expense">Wydatki</PlotKey>
      </p>
      <Plot ticks={ticks} className="mt-[34px] h-[216px]">
        <ul key={months[0].month} aria-label="Miesiące" className="absolute inset-0 flex">
          {months.map(({ month, income, expenses, known }, i) => {
            const short = monthName(month).slice(0, 3).toLowerCase();
            if (!known) {
              return (
                <li key={month} aria-hidden className="relative h-full flex-1">
                  <span className={cn(LABEL, "text-ink-soft/60")}>{short}</span>
                </li>
              );
            }
            const left = income - expenses;
            const lines = [
              monthAndYear(month),
              `Przychody: ${money(income)}`,
              `Wydatki: ${money(expenses)}`,
              `Zostało: ${signedMoney(left)}`,
            ];
            const style = (amount: number, n: number) =>
              ({
                height: barHeight(ticks, amount),
                "--at": "0.7s",
                "--i": i * 2 + n,
              }) as CSSProperties;
            return (
              <li key={month} className="h-full flex-1">
                <Link
                  href={spanHref(month, today)}
                  aria-label={`Raport: ${lines.join(", ")}`}
                  className="group/tip relative flex h-full items-end justify-center gap-0.5 rounded-t-xl hover:bg-white/40 focus-visible:bg-white/40"
                >
                  <span aria-hidden className={cn(BAR, "bg-chart-income")} style={style(income, 0)} />
                  <span aria-hidden className={cn(BAR, "bg-chart-expense")} style={style(expenses, 1)} />
                  <span
                    aria-hidden
                    className={cn(LABEL, month === monthOf(today) ? "font-semibold" : "text-ink-soft")}
                  >
                    {short}
                    <span
                      className={cn(
                        "block font-semibold tabular-nums",
                        left >= 0 ? "text-positive" : "text-danger"
                      )}
                    >
                      {signedZloty(left)}
                    </span>
                  </span>
                  <Tip align={i === 0 ? "start" : i === months.length - 1 ? "end" : "center"}>
                    {lines.join("\n")}
                  </Tip>
                </Link>
              </li>
            );
          })}
        </ul>
      </Plot>
      <PlotTable
        className="mt-[58px]"
        head={["Miesiąc", "Przychody", "Wydatki", "Zostało"]}
        rows={shown.map(({ month, income, expenses }) => ({
          key: month,
          label: monthAndYear(month),
          cells: [money(income), money(expenses), signedMoney(income - expenses)],
        }))}
      />
    </>
  );
}
