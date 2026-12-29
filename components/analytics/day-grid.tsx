"use client";

import {
  memo,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
} from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { SideScroll } from "@/components/glass/side-scroll";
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
const LABEL = "self-center text-[13px] leading-none whitespace-nowrap text-ink-soft";
/** Na dotyku kratki są pod palec, a rok przewija się w bok. Wiersze te same co dni tygodnia. */
const PHONE_ROWS = "touch:grid-rows-[18px_repeat(7,26px)]";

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
  const last = days.findLast(({ total }) => total !== null)?.date;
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
        data-scroll-end={day.date === last || undefined}
        tabIndex={day.date === stop ? 0 : -1}
        aria-label={describe(day).join(": ")}
        className={cn(
          shape,
          SHADES[day.shade],
          "hover:outline-2 hover:outline-offset-1 hover:outline-ink",
          day.date === stop &&
            "touch:outline-2 touch:outline-offset-1 touch:outline-ink"
        )}
        style={place}
      />
    );
  });
});

/** Wybrany dzień pod mapą, tylko na dotyku: tam nie ma dymka pod kursorem. */
function DayPanel({ day, ref }: { day: MapDay; ref: Ref<HTMLDivElement> }) {
  const [name, amount] = describe(day);
  return (
    <div
      ref={ref}
      className="mt-2 hidden min-h-[52px] items-center justify-between gap-3 rounded-2xl bg-white/50 py-1 pr-1 pl-3.5 touch:flex"
    >
      <p aria-live="polite" className="min-w-0 text-sm leading-snug">
        <span className="block text-ink-soft first-letter:uppercase">{name}</span>
        <span className="font-semibold tabular-nums">{amount}</span>
      </p>
      <Link
        href={expensesHref({ from: day.date, to: day.date })}
        prefetch={false}
        className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium"
      >
        Wpisy
        <ArrowUpRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}

/**
 * Kratki dni całego roku. Klawiatura wchodzi na jedną z nich, a dalej chodzą po nich strzałki.
 * Na dotyku kliknięcie nie otwiera od razu wpisów, tylko pokazuje dzień pod mapą.
 */
export function DayGrid({ year, totals }: { year: string; totals: (number | null)[] }) {
  const { days, weeks, months } = useMemo(() => dayMap(year, totals), [year, totals]);
  const known = days.filter(({ total }) => total !== null);
  const [shown, setShown] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  // Po zmianie roku dawnego dnia już nie ma.
  const chosen = known.find(({ date }) => date === focused) ?? known.at(-1);
  const stop = chosen?.date;
  const panel = useRef<HTMLDivElement>(null);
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

  function onClickCapture(e: MouseEvent) {
    const date = dateAt(e.target);
    // Bez panelu dnia (komputer) kratka jest zwykłym odnośnikiem.
    if (!date || !panel.current?.offsetHeight || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    setFocused(date);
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
      onClickCapture={onClickCapture}
      className="mt-3.5"
    >
      <div className="touch:flex touch:gap-1">
        <div aria-hidden className={cn("hidden gap-[3px] pt-1 touch:grid", PHONE_ROWS)}>
          <span />
          {WEEKDAYS.map((name, i) => (
            <span key={i} className={LABEL}>
              {name}
            </span>
          ))}
        </div>
        <SideScroll
          view={year}
          className="touch:scroll-thin touch:relative touch:min-w-0 touch:flex-1 touch:overflow-x-auto touch:overscroll-x-contain"
        >
          <div
            className={cn(
              "grid grid-cols-[28px_repeat(var(--weeks),minmax(0,1fr))] gap-[3px] touch:w-max touch:p-1 touch:grid-cols-[0px_repeat(var(--weeks),26px)]",
              PHONE_ROWS
            )}
            style={{ "--weeks": weeks } as CSSProperties}
          >
            {months.map((week, i) => (
              <span
                key={i}
                aria-hidden
                className={LABEL}
                style={{ gridRow: 1, gridColumn: week + 2 }}
              >
                {monthName(`${year}-${String(i + 1).padStart(2, "0")}`).slice(0, 3).toLowerCase()}
              </span>
            ))}
            {WEEKDAYS.map((name, i) => (
              <span
                key={i}
                aria-hidden
                className={cn(LABEL, "touch:hidden")}
                style={{ gridRow: i + 2, gridColumn: 1 }}
              >
                {name}
              </span>
            ))}
            <Cells days={days} stop={stop} />
            {hint && (
              <span
                aria-hidden
                className="pointer-events-none relative z-20 touch:hidden"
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
        </SideScroll>
      </div>
      {chosen && <DayPanel ref={panel} day={chosen} />}
    </div>
  );
}
