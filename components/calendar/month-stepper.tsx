"use client";

import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

import { useCalendarNav } from "@/components/calendar/calendar-nav";
import { glassButton } from "@/components/glass/button";
import { canShowMonth, monthOf, shiftMonth } from "@/lib/calendar";
import { monthAndYear } from "@/lib/dashboard";

/** Poprzedni i następny miesiąc; „Dziś” wraca do bieżącego. */
export function MonthStepper() {
  const { month, today, show } = useCalendarNav();

  const step = (label: string, by: number, Icon: LucideIcon) => {
    const target = shiftMonth(month, by);
    return (
      <button
        type="button"
        aria-label={label}
        disabled={!canShowMonth(target, today)}
        onClick={() => show({ month: target })}
        className="grid size-9 cursor-pointer place-items-center rounded-full transition-colors hover:bg-white/60 disabled:pointer-events-none disabled:opacity-35"
      >
        <Icon aria-hidden className="size-4" />
      </button>
    );
  };

  return (
    <>
      {month !== monthOf(today) && (
        <button
          type="button"
          onClick={() => show({ month: monthOf(today) })}
          className={glassButton({ tone: "light" })}
        >
          Dziś
        </button>
      )}
      <div role="group" aria-label="Miesiąc" className="flex h-11 items-center rounded-full bg-white/50 p-1">
        {step("Poprzedni miesiąc", -1, ChevronLeft)}
        <span aria-live="polite" className="min-w-[130px] px-1 text-center text-sm font-semibold">
          {monthAndYear(month)}
        </span>
        {step("Następny miesiąc", 1, ChevronRight)}
      </div>
    </>
  );
}
