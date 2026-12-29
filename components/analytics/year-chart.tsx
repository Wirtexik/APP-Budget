import type { CSSProperties } from "react";
import Link from "next/link";

import { Plot, PlotKey, PlotTable, barHeight } from "@/components/glass/plot";
import { SideScroll } from "@/components/glass/side-scroll";
import { Tip } from "@/components/glass/tip";
import { spanHref, type YearMonth } from "@/lib/analytics";
import { monthOf } from "@/lib/calendar";
import { axisTicks, monthAndYear, monthName } from "@/lib/dashboard";
import { money, signedMoney, signedZloty, wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

const BAR = "bar w-[min(24px,30%)] rounded-t";
const LABEL = "absolute inset-x-0 top-full mt-2 text-center text-[13px]";

/**
 * Na telefonie pod 12 miesiącami nie ma miejsca na kwoty, więc przewijają się w bok.
 * Przewijane pole sięga pod wykres, bo tam są podpisy.
 */
const PHONE_SCROLL =
  "@max-[600px]:scroll-thin @max-[600px]:absolute @max-[600px]:inset-x-0 @max-[600px]:top-0 @max-[600px]:-bottom-[52px] @max-[600px]:overflow-x-auto @max-[600px]:overflow-y-hidden @max-[600px]:overscroll-x-contain";
const PHONE_MONTHS =
  "@max-[600px]:right-auto @max-[600px]:bottom-[52px] @max-[600px]:w-[744px]";

/** Przychody i wydatki miesiąc po miesiącu; kliknięcie otwiera raport miesiąca. */
export function YearChart({ months, today }: { months: YearMonth[]; today: string }) {
  const ticks = axisTicks(Math.max(...months.flatMap((m) => [m.income, m.expenses])));
  const shown = months.filter(({ known }) => known);
  const latest = shown.at(-1)?.month;

  return (
    <>
      <p className="mt-3 flex gap-[18px] text-sm text-ink-soft">
        <PlotKey className="bg-chart-income">Przychody</PlotKey>
        <PlotKey className="bg-chart-expense">Wydatki</PlotKey>
      </p>
      <Plot ticks={ticks} className="mt-[34px] h-[216px]">
        <SideScroll view={months[0].month} className={PHONE_SCROLL}>
          <ul key={months[0].month} aria-label="Miesiące" className={cn("absolute inset-0 flex", PHONE_MONTHS)}>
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
                <li
                  key={month}
                  data-scroll-end={month === latest || undefined}
                  className="h-full flex-1"
                >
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
                          "block font-semibold tabular-nums @min-[600px]:@max-[760px]:text-[11px]",
                          left >= 0 ? "text-positive" : "text-danger"
                        )}
                      >
                        {signedZloty(left)}
                      </span>
                    </span>
                    <Tip
                      align={i === 0 ? "start" : i === months.length - 1 ? "end" : "center"}
                      className="@max-[600px]:hidden"
                    >
                      {lines.join("\n")}
                    </Tip>
                  </Link>
                </li>
              );
            })}
          </ul>
        </SideScroll>
      </Plot>
      <PlotTable
        className="mt-[58px]"
        head={["Miesiąc", "Przychody", "Wydatki", "Zostało"]}
        rows={shown.map(({ month, income, expenses }) => ({
          key: month,
          label: monthAndYear(month),
          cells: [money(income), money(expenses), signedMoney(income - expenses)],
          phoneCells: [wholeZloty(income), wholeZloty(expenses), signedZloty(income - expenses)],
        }))}
      />
    </>
  );
}
