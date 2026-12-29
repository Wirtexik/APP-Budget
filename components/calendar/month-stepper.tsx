"use client";

import { useCalendarNav } from "@/components/calendar/calendar-nav";
import { glassButton } from "@/components/glass/button";
import { Stepper } from "@/components/glass/stepper";
import { canShowMonth, monthOf, shiftMonth } from "@/lib/calendar";
import { monthAndYear } from "@/lib/dashboard";

/** Poprzedni i następny miesiąc; „Dziś” wraca do bieżącego. */
export function MonthStepper() {
  const { month, today, show } = useCalendarNav();

  const step = (label: string, by: number) => {
    const target = shiftMonth(month, by);
    return {
      label,
      disabled: !canShowMonth(target, today),
      onClick: () => show({ month: target }),
    };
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
      <Stepper
        label="Miesiąc"
        className="@max-[600px]:flex-1"
        value={monthAndYear(month)}
        previous={step("Poprzedni miesiąc", -1)}
        next={step("Następny miesiąc", 1)}
      />
    </>
  );
}
