import type { CSSProperties } from "react";

import { Tip } from "@/components/glass/tip";
import { DAY_MONTH, parseDateKey } from "@/lib/budget";
import { monthName } from "@/lib/dashboard";
import { roughly, type BalancePoint } from "@/lib/forecast";
import { wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Pole rysunku; szerokość dopasowuje się do karty. */
const WIDTH = 300;
const HEIGHT = 96;
const MARGIN = 8;
/** Bliżej brzegu „dziś” zasłoniłoby podpis pierwszego albo ostatniego dnia. */
const NEAR_EDGE = 0.14;

const shortDay = (date: string) =>
  `${parseDateKey(date).getDate()} ${monthName(date).slice(0, 3).toLowerCase()}`;

/** Suma na kontach dzień po dniu: do dziś linia ciągła, dalej przerywana prognoza. */
export function BalanceLine({ points, today }: { points: BalancePoint[]; today: string }) {
  const known = points.flatMap(({ amount }) => amount ?? []);
  const low = Math.min(...known);
  const spread = Math.max(...known) - low;
  const last = points.length - 1;
  const place = ({ amount }: BalancePoint, i: number) => {
    const y = spread === 0 ? 0.5 : ((amount ?? low) - low) / spread;
    return `${((i / last) * WIDTH).toFixed(1)} ${(HEIGHT - MARGIN - y * (HEIGHT - 2 * MARGIN)).toFixed(1)}`;
  };
  const path = (part: (point: BalancePoint) => boolean) =>
    points
      .map((point, i) => (point.amount !== null && part(point) ? place(point, i) : null))
      .filter((point) => point !== null)
      .join("L");

  const now = points.findIndex(({ date }) => date === today);
  const at = now / last;
  const ahead = now >= 0 && now < last;
  const line = "fill-none stroke-ink stroke-2";

  return (
    <div className="mt-3 mb-3.5">
      <div className="relative h-24">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden
          className="block size-full overflow-visible [stroke-linecap:round] [stroke-linejoin:round]"
        >
          {ahead && (
            <line
              x1={at * WIDTH}
              x2={at * WIDTH}
              y1="0"
              y2={HEIGHT}
              vectorEffect="non-scaling-stroke"
              className="stroke-ink/20"
            />
          )}
          <path d={`M${path(({ date }) => date <= today)}`} vectorEffect="non-scaling-stroke" className={line} />
          {ahead && (
            <path
              d={`M${path(({ date }) => date >= today)}`}
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
              className={line}
            />
          )}
        </svg>
        {/* Pod kursorem dzień i kwota. To dodatek: dokładne salda dni są w Kalendarzu. */}
        <div
          aria-hidden
          className="absolute inset-y-0 flex"
          style={{ insetInline: `${-50 / last}%` } as CSSProperties}
        >
          {points.map(({ date, amount }, i) => (
            <span key={date} className="group/tip relative flex-1">
              {amount !== null && (
                <>
                  <span className="absolute inset-y-0 left-1/2 border-l border-ink/30 opacity-0 group-hover/tip:opacity-100" />
                  <Tip align={i < 5 ? "start" : i > last - 5 ? "end" : "center"}>
                    {`${DAY_MONTH.format(parseDateKey(date))}${date > today ? ", prognoza" : ""}\n${
                      date > today ? `ok. ${wholeZloty(roughly(amount))}` : wholeZloty(amount)
                    } zł`}
                  </Tip>
                </>
              )}
            </span>
          ))}
        </div>
      </div>
      <p aria-hidden className="relative mt-1 flex h-5 justify-between text-[13px] text-ink-soft">
        <span className={cn(ahead && at < NEAR_EDGE && "invisible")}>{shortDay(points[0].date)}</span>
        {ahead && (
          <span
            className="absolute"
            style={
              at < NEAR_EDGE
                ? { left: 0 }
                : at > 1 - NEAR_EDGE
                  ? { right: 0 }
                  : { left: `${at * 100}%`, translate: "-50%" }
            }
          >
            dziś
          </span>
        )}
        <span className={cn(ahead && at > 1 - NEAR_EDGE && "invisible")}>
          {shortDay(points[last].date)}
        </span>
      </p>
    </div>
  );
}
