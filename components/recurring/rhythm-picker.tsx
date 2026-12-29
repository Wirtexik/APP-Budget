"use client";

import { sheetChip } from "@/components/glass/chip";
import {
  SCHEDULE_PRESETS,
  describeFrequency,
  presetFor,
  type SchedulePreset,
} from "@/lib/recurring";
import type { RuleFormValues } from "@/lib/recurring-input";
import type { Rule } from "@/lib/recurring-plan";

type Rhythm = Pick<RuleFormValues, "frequency" | "intervalCount">;

/** Od najczęstszych. */
const PRESETS: SchedulePreset[] = ["monthly", "weekly", "biweekly", "quarterly", "yearly", "daily"];

/** Jak często. Rytm spoza listy (np. „co 5 tygodni”) zostaje osobną pozycją. */
export function RhythmPicker({
  frequency,
  intervalCount,
  rule,
  disabled,
  onChange,
}: Rhythm & {
  rule: Rule | null;
  disabled: boolean;
  onChange: (rhythm: Rhythm) => void;
}) {
  const options: Rhythm[] = PRESETS.map((key) => SCHEDULE_PRESETS[key]);
  if (rule && !presetFor(rule.frequency, rule.interval_count)) {
    options.unshift({ frequency: rule.frequency, intervalCount: rule.interval_count });
  }

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">Jak często</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = option.frequency === frequency && option.intervalCount === intervalCount;
          return (
            <button
              key={`${option.frequency}:${option.intervalCount}`}
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange({ frequency: option.frequency, intervalCount: option.intervalCount })
              }
              className={sheetChip(active)}
            >
              {describeFrequency(option.frequency, option.intervalCount)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
