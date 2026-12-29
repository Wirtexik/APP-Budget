"use client";

import type { KeyboardEvent } from "react";

import { WEEK_GRID } from "@/components/calendar/calendar-grid";
import { DayChip } from "@/components/calendar/day-chip";
import { DayDots } from "@/components/calendar/day-dots";
import type { Account } from "@/lib/accounts";
import { DAY_MONTH, parseDateKey, type Category, type Id } from "@/lib/budget";
import {
  balanceLabel,
  canMove,
  chipOf,
  dayAfterKey,
  dotOf,
  isPlanned,
  monthOf,
  type CalendarDay,
} from "@/lib/calendar";
import { monthAndYear } from "@/lib/dashboard";
import { thousands, tightMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const WEEKDAYS = [
  ["Pon.", "poniedziałek"],
  ["Wt.", "wtorek"],
  ["Śr.", "środa"],
  ["Czw.", "czwartek"],
  ["Pt.", "piątek"],
  ["Sob.", "sobota"],
  ["Niedz.", "niedziela"],
];
/** Na telefonie „Niedz.” nie mieści się nad kratką. */
const NARROW: Record<string, string> = { "Niedz.": "Ndz." };

/** Tyle wierszy mieści kratka; gdy jest ich więcej, ostatnie miejsce zajmuje „i jeszcze 4”. */
const ROWS = 3;

/** Przenosi fokus na dzień, żeby strzałki ruszały od niego. */
export const focusDay = (date: string, options?: FocusOptions) =>
  document.querySelector<HTMLElement>(`[role="grid"] [data-day="${date}"]`)?.focus(options);

/** To, co jest wspólne dla wszystkich kratek. */
interface GridContext {
  month: string;
  today: string;
  categoryById: Map<Id, Category>;
  accounts: Account[];
  account: Account | null;
}

function DayCell({
  day: { date, balance, rows },
  context: { month, today, categoryById, accounts, account },
  picked,
  over,
  lifted,
  onPick,
}: {
  day: CalendarDay;
  context: GridContext;
  picked: boolean;
  /** Nad tym dniem jest przeciągany wpis. */
  over: boolean;
  lifted: string | null;
  onPick: (date: string) => void;
}) {
  const chips = rows.map((row) => ({ row, chip: chipOf(row, categoryById, accounts, account) }));
  const shown = chips.slice(0, chips.length > ROWS ? ROWS - 1 : ROWS);
  const more = chips.length - shown.length;
  const day = parseDateKey(date);
  const isToday = date === today;

  // Kratka to dla czytnika ekranu jeden przycisk, więc jej nazwa mówi wszystko, co widać.
  const label = [
    DAY_MONTH.format(day),
    balance !== null && `${balanceLabel(date, today).toLowerCase()} ${tightMoney(balance)} zł`,
    ...shown.map(
      ({ chip }) =>
        `${chip.title}${chip.count > 1 ? ` ×${chip.count}` : ""} ${chip.incoming ? "+" : ""}${tightMoney(chip.amount)} zł`
    ),
    more > 0 && `i jeszcze ${more}`,
  ];

  return (
    <div
      role="gridcell"
      data-day={date}
      tabIndex={picked ? 0 : -1}
      aria-selected={picked}
      aria-current={isToday ? "date" : undefined}
      aria-label={label.filter(Boolean).join(", ")}
      onClick={() => onPick(date)}
      className={cn(
        "flex min-h-[122px] min-w-0 cursor-pointer flex-col gap-[3px] rounded-[15px] px-1.5 pt-[7px] pb-1.5 transition-colors duration-200",
        date > today ? "bg-white/24" : "bg-white/50",
        monthOf(date) !== month && "opacity-55",
        "@max-[600px]:min-h-[60px] @max-[600px]:items-center @max-[600px]:gap-px @max-[600px]:rounded-[13px] @max-[600px]:px-0 @max-[600px]:pt-[5px]",
        picked && "@max-[600px]:bg-white/92",
        over ? "bg-white" : "hover:bg-white/72",
        (over || picked) && "shadow-[inset_0_0_0_2px_var(--ink)]"
      )}
    >
      {/* Ucięte saldo wprowadzałoby w błąd, więc w ciasnej kratce schodzi do drugiej linii. */}
      <span className="flex flex-wrap items-center gap-x-1 px-[3px] pb-[3px] text-[13px] @max-[600px]:contents">
        <span
          className={cn(
            "text-[15px] font-semibold @max-[600px]:min-w-6 @max-[600px]:text-center @max-[600px]:leading-[22px]",
            isToday &&
              "-ml-[3px] rounded-[9px] bg-ink px-[7px] text-white @max-[600px]:ml-0 @max-[600px]:px-[5px]"
          )}
        >
          {day.getDate()}
        </span>
        {balance !== null && (
          <span
            className={cn(
              "ml-auto whitespace-nowrap tabular-nums @max-[600px]:ml-0 @max-[600px]:text-xs",
              balance < 0 ? "font-semibold text-danger" : "text-ink-soft"
            )}
          >
            <span className="@max-[600px]:hidden">{tightMoney(balance)}</span>
            <span className="hidden @max-[600px]:inline">{thousands(balance)}</span>
          </span>
        )}
      </span>
      <span className="contents @max-[600px]:hidden">
        {shown.map(({ row, chip }) => (
          <DayChip
            key={row.key}
            row={row}
            chip={chip}
            planned={isPlanned(row, today)}
            movable={canMove(row, categoryById)}
            lifted={row.key === lifted}
          />
        ))}
        {more > 0 && (
          <span className="truncate pl-[7px] text-[13px] text-ink-soft">i jeszcze {more}</span>
        )}
      </span>
      <DayDots kinds={rows.map((row) => dotOf(row, today, categoryById))} />
    </div>
  );
}

/** Dni miesiąca. Strzałki, Home i End chodzą po dniach, a wybrany pokazuje się obok. */
export function MonthGrid({
  days,
  context,
  picked,
  over,
  lifted,
  onPick,
}: {
  days: CalendarDay[];
  context: GridContext;
  picked: string;
  over: string | null;
  lifted: string | null;
  onPick: (date: string) => void;
}) {
  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dates = days.map(({ date }) => date);
    const next = dayAfterKey(dates, picked, e.key);
    if (next === null) return;
    e.preventDefault();
    onPick(next);
    focusDay(next);
  }

  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  return (
    <div
      role="grid"
      aria-label={monthAndYear(context.month)}
      onKeyDown={onKeyDown}
      className="grid gap-[5px] select-none @max-[600px]:gap-[3px]"
    >
      <div role="row" className={cn(WEEK_GRID, "pt-0.5 pb-0.5 text-[13px] text-ink-soft")}>
        {WEEKDAYS.map(([short, name]) => (
          <span key={name} role="columnheader" aria-label={name} className="px-[9px] @max-[600px]:px-0 @max-[600px]:text-center">
            <span className={cn(short in NARROW && "@max-[600px]:hidden")}>{short}</span>
            {short in NARROW && <span className="hidden @max-[600px]:inline">{NARROW[short]}</span>}
          </span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0].date} role="row" className={WEEK_GRID}>
          {week.map((day) => (
            <DayCell
              key={day.date}
              day={day}
              context={context}
              picked={day.date === picked}
              over={day.date === over}
              lifted={lifted}
              onPick={onPick}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
