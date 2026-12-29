import type { CSSProperties } from "react";

import { Plot, PlotKey, PlotTable, barHeight } from "@/components/glass/plot";
import { Tip, phoneAlign } from "@/components/glass/tip";
import { weekLabel, type WeekBar } from "@/lib/analytics";
import { shiftMonth } from "@/lib/calendar";
import { axisTicks, monthGenitive, monthName } from "@/lib/dashboard";
import { money, tightMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const BAR = "bar block w-full rounded-t";

/** Wydatki po siedem dni, a obok na szaro te same dni poprzedniego miesiąca. */
export function WeeksChart({
  bars,
  month,
  compare,
}: {
  bars: WeekBar[];
  /** `RRRR-MM`. */
  month: string;
  /** Czy jest z czym porównać. */
  compare: boolean;
}) {
  const name = monthName(month).toLowerCase();
  const previous = monthName(shiftMonth(month, -1)).toLowerCase();
  const ticks = axisTicks(
    Math.max(...bars.flatMap(({ total, before }) => (compare ? [total, before] : [total])))
  );
  const style = (amount: number, i: number) =>
    ({ height: barHeight(ticks, amount), "--at": "0.7s", "--i": i }) as CSSProperties;

  return (
    <>
      {compare && (
        <p className="mt-3 flex gap-[18px] text-sm text-ink-soft">
          <PlotKey className="bg-ink/24">{previous}</PlotKey>
          <PlotKey className="bg-chart-expense">{name}</PlotKey>
        </p>
      )}
      <Plot ticks={ticks} className="mt-[34px] h-[216px]">
        {/* Inny miesiąc to nowe słupki, więc animacja wzrostu gra od początku. */}
        <ul key={month} aria-label="Tygodnie" className="absolute inset-0 flex">
          {bars.map((bar, i) => {
            const { total, before, phase } = bar;
            const now = phase === "ahead" ? "jeszcze nic" : money(total);
            const lines = [
              `${weekLabel(bar)} ${monthGenitive(`${month}-01`)}${phase === "now" ? ", do dziś" : ""}: ${now}`,
              ...(compare ? [`${previous}: ${money(before)}`] : []),
            ];
            return (
              <li
                key={bar.first}
                tabIndex={0}
                aria-label={lines.join(", ")}
                className="group/tip relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-xl hover:bg-white/40 focus-visible:bg-white/40"
              >
                {compare && (
                  <span aria-hidden className="flex h-full w-[min(46px,34%)] items-end">
                    <span className={cn(BAR, "bg-ink/24")} style={style(before, i * 2)} />
                  </span>
                )}
                <span aria-hidden className="relative flex h-full w-[min(46px,34%)] items-end">
                  <span className={cn(BAR, "bg-chart-expense")} style={style(total, i * 2 + 1)} />
                  {total > 0 && (
                    <span
                      // Obok wyższego szarego słupka kwota rośnie w wolną stronę.
                      className={cn(
                        "absolute bottom-(--own) mb-[5px] text-[13px] leading-tight font-semibold whitespace-nowrap",
                        // Na telefonie tydzień jest wąski: kwota bez „zł” stoi pośrodku, nad wyższym.
                        "@max-[600px]:bottom-(--pair) @max-[600px]:-translate-x-1/2",
                        compare ? "left-0" : "left-1/2 -translate-x-1/2"
                      )}
                      style={
                        {
                          "--own": barHeight(ticks, total),
                          "--pair": barHeight(ticks, compare ? Math.max(total, before) : total),
                        } as CSSProperties
                      }
                    >
                      {tightMoney(total)}
                      <span className="@max-[600px]:hidden">{"\u00a0"}zł</span>
                    </span>
                  )}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-0 top-full mt-2 text-center text-[13px]",
                    phase === "now" ? "font-semibold" : "text-ink-soft"
                  )}
                >
                  {weekLabel(bar)}
                </span>
                <Tip
                  align={i === bars.length - 1 ? "end" : "center"}
                  onTap
                  className={phoneAlign(i, bars.length)}
                >
                  {lines.join("\n")}
                </Tip>
              </li>
            );
          })}
        </ul>
      </Plot>
      <PlotTable
        className="mt-[38px]"
        head={["Dni", ...(compare ? [monthName(shiftMonth(month, -1))] : []), monthName(month)]}
        rows={bars.map((bar) => ({
          key: weekLabel(bar),
          label: weekLabel(bar),
          cells: [
            ...(compare ? [money(bar.before)] : []),
            bar.phase === "ahead" ? "–" : money(bar.total),
          ],
        }))}
      />
    </>
  );
}
