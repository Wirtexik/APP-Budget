"use client";

import { Field, SHEET_INPUT } from "@/components/glass/field";
import { Segmented } from "@/components/glass/segmented";
import type { EndMode } from "@/lib/recurring";
import type { RuleFormValues } from "@/lib/recurring-input";
import { cn } from "@/lib/utils";

const MODES: { value: EndMode; label: string }[] = [
  { value: "never", label: "Bez końca" },
  { value: "date", label: "Do dnia" },
  { value: "count", label: "Kilka razy" },
];

/** Do kiedy: bez końca, do wybranego dnia albo określoną liczbę razy (np. raty). */
export function EndPicker({
  values: { endMode, endDate, times },
  again,
  min,
  disabled,
  onChange,
}: {
  values: Pick<RuleFormValues, "endMode" | "endDate" | "times">;
  /** Zmiana trwającej płatności: liczy się to, co jeszcze zostało. */
  again: boolean;
  min: string;
  disabled: boolean;
  onChange: (patch: Partial<RuleFormValues>) => void;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <span aria-hidden className="text-sm text-ink-soft">
          Jak długo
        </span>
        <Segmented
          solid
          label="Jak długo"
          options={MODES}
          value={endMode}
          onChange={(mode) => onChange({ endMode: mode })}
        />
      </div>
      {endMode === "date" && (
        <Field
          label="Ostatni dzień"
          type="date"
          min={min}
          className={cn(SHEET_INPUT, "sm:w-52")}
          value={endDate}
          disabled={disabled}
          onChange={(e) => onChange({ endDate: e.target.value })}
        />
      )}
      {endMode === "count" && (
        <Field
          label={again ? "Ile razy jeszcze" : "Ile razy"}
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          placeholder="np. 12"
          className={cn(SHEET_INPUT, "sm:w-52")}
          value={times}
          disabled={disabled}
          onChange={(e) => onChange({ times: e.target.value.replace(/\D/g, "") })}
        />
      )}
    </div>
  );
}
