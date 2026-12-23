"use client";

import { memo, useMemo, useState, type FocusEvent, type KeyboardEvent } from "react";
import Link from "next/link";

import { DAY_MONTH, WEEKDAY, parseDateKey, shiftDay } from "@/lib/budget";
import { dayMap, type MapDay } from "@/lib/day-map";
import { monthName } from "@/lib/dashboard";
import { expensesHref } from "@/lib/history-query";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

const SHADES = ["bg-ink/10", "bg-map-1", "bg-map-2", "bg-map-3", "bg-map-4", "bg-map-5"];
const WEEKDAYS = ["pon.", "", "śr.", "", "pt.", "", "nd."];
/** O ile dni przenosi strzałka: w bok o tydzień, bo tydzień to kolumna. */
const STEPS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
/** Tyle kolumn od brzegu dymek rośnie do środka. */
const EDGE = 6;

const describe = ({ date, total }: MapDay) => {
  const day = parseDateKey(date);
  return [
    `${WEEKDAY.format(day)}, ${DAY_MONTH.format(day)}`,
    total ? money(total) : "bez wydatków",
  ];
};

const dateAt = (target: EventTarget) =>
  target instanceof Element
    ? (target.closest<HTMLElement>("[data-day]")?.dataset.day ?? null)
    : null;

/**
 * Same kratki. Dymek zmienia się przy każdym ruchu myszy, a kratek jest 365, więc `memo`
 * pilnuje, żeby nie rysowały się wtedy od nowa.
 */
const Cells = memo(function Cells({ days, stop }: { days: MapDay[]; stop: string | undefined }) {
  return days.map((day) => {
    const place = { gridColumn: day.week + 2, gridRow: day.weekday + 2 };
    const shape = "aspect-square rounded-[4px]";
    return day.total === null ? (
      <span key={day.date} aria-hidden className={cn(shape, "bg-ink/4")} style={place} />
    ) : (
      <Link
        key={day.date}
        href={expensesHref({ from: day.date, to: day.date })}
        prefetch={false}
        data-day={day.date}
        tabIndex={day.date === stop ? 0 : -1}
        aria-label={describe(day).join(": ")}
        className={cn(
          shape,
          SHADES[day.shade],
          "hover:outline-2 hover:outline-offset-1 hover:outline-ink"
        )}
        style={place}
      />
    );
  });
});

/** Kratki dni całego roku. Klawiatura wchodzi na jedną z nich, a dalej chodzą po nich strzałki. */
export function DayGrid({ year, totals }: { year: string; totals: (number | null)[] }) {
  const { days, weeks, months } = useMemo(() => dayMap(year, totals), [year, totals]);
  const known = days.filter(({ total }) => total !== null);
  const [shown, setShown] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  // Po zmianie roku dawnego dnia już nie ma.
  const stop = (known.find(({ date }) => date === focused) ?? known.at(-1))?.date;
  const hint = known.find(({ date }) => date === shown);

  function dayAfter(key: string, from: string) {
    if (key === "Home") return known[0].date;
    if (key === "End") return known[known.length - 1].date;
    return key in STEPS ? shiftDay(from, STEPS[key]) : null;
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const from = dateAt(e.target);
    if (!from || e.ctrlKey || e.metaKey || e.altKey) return;
    const to = dayAfter(e.key, from);
    if (to === null) return;
    e.preventDefault();
    e.currentTarget.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
  }

  function onFocus(e: FocusEvent) {
    const date = dateAt(e.target);
    setShown(date);
    if (date) setFocused(date);
  }

  return (
    <div
      role="group"
      aria-label={`Wydatki dzień po dniu, ${year}`}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={() => setShown(null)}
      onPointerOver={(e) => setShown(dateAt(e.target))}
      onPointerLeave={() => setShown(null)}
      className="mt-3.5 grid gap-[3px]"
      style={{ gridTemplateColumns: `28px repeat(${weeks}, minmax(0, 1fr))` }}
    >
      {months.map((week, i) => (
        <span
          key={i}
          aria-hidden
          className="self-center text-[13px] leading-none whitespace-nowrap text-ink-soft"
          style={{ gridRow: 1, gridColumn: week + 2 }}
        >
          {monthName(`${year}-${String(i + 1).padStart(2, "0")}`).slice(0, 3).toLowerCase()}
        </span>
      ))}
      {WEEKDAYS.map((name, i) => (
        <span
          key={i}
          aria-hidden
          className="self-center text-[13px] leading-none whitespace-nowrap text-ink-soft"
          style={{ gridRow: i + 2, gridColumn: 1 }}
        >
          {name}
        </span>
      ))}
      <Cells days={days} stop={stop} />
      {hint && (
        <span
          aria-hidden
          className="pointer-events-none relative z-20"
          style={{ gridColumn: hint.week + 2, gridRow: hint.weekday + 2 }}
        >
          <span
            className={cn(
              "absolute bottom-full mb-2 w-max rounded-xl bg-ink px-3 py-2 text-[13px] leading-snug whitespace-pre-line text-white shadow-[0_10px_24px_-10px_rgb(0_0_0/0.6)]",
              hint.week < EDGE
                ? "left-0"
                : hint.week > weeks - EDGE
                  ? "right-0"
                  : "left-1/2 -translate-x-1/2"
            )}
          >
            {describe(hint).join("\n")}
          </span>
        </span>
      )}
    </div>
  );
}
