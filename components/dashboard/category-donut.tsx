"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";

import { SPAN, TOUCH_WRAP } from "@/components/glass/grid";
import { Glow } from "@/components/glass/glow";
import { money, wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface DonutSlice {
  label: string;
  /** W groszach. */
  total: number;
  color: string;
  /** Te wydatki w Transakcjach. */
  href: string;
}

/** Przerwa między kolorami, w procentach obwodu. */
const GAP = 0.6;

/** Wydatki miesiąca wg kategorii. Lista obok wykresu podaje te same liczby. */
export function CategoryDonut({
  index,
  month,
  slices,
}: {
  index: number;
  /** „Grudzień 2026”. */
  month: string;
  slices: DonutSlice[];
}) {
  // Wskazana kategoria zostaje w kolorze, reszta blednie – w obu miejscach naraz.
  const [active, setActive] = useState<number | null>(null);
  const total = slices.reduce((sum, slice) => sum + slice.total, 0);

  const arcs = slices.map((slice, i) => {
    const before = slices.slice(0, i).reduce((sum, { total }) => sum + total, 0);
    const length = Math.max((slice.total / total) * 100 - GAP, 0.3);
    return { color: slice.color, length, start: (before / total) * 100 };
  });

  return (
    <section
      className={cn(SPAN.side, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Na co poszło</h2>
      <p className="text-sm text-ink-soft">{month}</p>

      <div className="relative mx-auto mt-2 mb-4 w-44">
        <svg viewBox="0 0 180 180" aria-hidden className="block w-full -rotate-90 fill-none">
          {arcs.length === 0 && (
            <circle cx="90" cy="90" r="76" strokeWidth="18" className="stroke-ink/8" />
          )}
          {arcs.map(({ color, length, start }, i) => (
            <circle
              key={slices[i].href}
              cx="90"
              cy="90"
              r="76"
              strokeWidth="18"
              stroke={color}
              pathLength="100"
              strokeDasharray={`${length} ${100 - length}`}
              strokeDashoffset={-start}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              className={cn(
                "transition-opacity duration-200",
                active !== null && active !== i && "opacity-25"
              )}
            />
          ))}
        </svg>
        <p className="pointer-events-none absolute inset-0 grid place-content-center text-center text-sm text-ink-soft">
          <b className="text-[23px] leading-tight font-semibold tracking-[-0.03em] text-ink">
            {wholeZloty(total)} zł
          </b>
          wydane
        </p>
      </div>

      {slices.length === 0 ? (
        <p className="pb-2 text-center text-[15px] text-ink-soft">
          W tym miesiącu nie ma jeszcze wydatków.
        </p>
      ) : (
        <ul>
          {slices.map(({ label, total: amount, color, href }, i) => (
            <li key={href}>
              <Link
                href={href}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={cn(
                  "flex items-center gap-[9px] rounded-lg px-1.5 py-1 text-sm transition-colors @max-[600px]:min-h-11 pointer-coarse:min-h-11",
                  active === i && "bg-white/50"
                )}
              >
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ background: color }}
                />
                <span className={cn("min-w-0 flex-1 truncate", TOUCH_WRAP)}>{label}</span>
                <span className="font-medium whitespace-nowrap tabular-nums">{money(amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
