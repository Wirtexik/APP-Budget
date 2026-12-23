"use client";

import { useAnalyticsNav } from "@/components/analytics/analytics-nav";
import { glassButton } from "@/components/glass/button";
import { Segmented } from "@/components/glass/segmented";
import { Stepper } from "@/components/glass/stepper";
import { canShowSpan, isYear, spanLabel, stepSpan, switchSpan } from "@/lib/analytics";

const KINDS = [
  { value: "month", label: "Miesiąc" },
  { value: "year", label: "Rok" },
] as const;

/** Miesiąc albo rok, strzałki do sąsiednich i „Dziś”, które wraca do bieżącego. */
export function PeriodControls() {
  const { span, today, show } = useAnalyticsNav();
  const year = isYear(span);
  const current = today.slice(0, span.length);

  const step = (label: string, by: number) => {
    const target = stepSpan(span, by);
    return { label, disabled: !canShowSpan(target, today), onClick: () => show(target) };
  };

  return (
    <>
      {span !== current && (
        <button type="button" onClick={() => show(current)} className={glassButton({ tone: "light" })}>
          Dziś
        </button>
      )}
      <Segmented
        label="Okres"
        options={[...KINDS]}
        value={year ? "year" : "month"}
        onChange={(kind) => show(switchSpan(span, kind === "year", today))}
      />
      <Stepper
        label={year ? "Rok" : "Miesiąc"}
        value={spanLabel(span)}
        previous={step(year ? "Poprzedni rok" : "Poprzedni miesiąc", -1)}
        next={step(year ? "Następny rok" : "Następny miesiąc", 1)}
      />
    </>
  );
}
