"use client";

import { Field, SHEET_INPUT } from "@/components/glass/field";
import { shiftDay } from "@/lib/budget";
import { cn } from "@/lib/utils";

/** Data w oknie, ze skrótami „Dziś” i „Wczoraj”. */
export function DateField({
  label = "Data",
  value,
  today,
  disabled,
  onChange,
}: {
  label?: string;
  value: string;
  today: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const shortcuts = [
    { name: "Dziś", date: today },
    { name: "Wczoraj", date: shiftDay(today, -1) },
  ];
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field
        label={label}
        type="date"
        required
        className={cn(SHEET_INPUT, "w-44")}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      {shortcuts.map(({ name, date }) => (
        <button
          key={name}
          type="button"
          aria-pressed={value === date}
          disabled={disabled}
          onClick={() => onChange(date)}
          className={cn(
            "h-[50px] cursor-pointer rounded-2xl px-4 text-[15px] font-medium transition-colors",
            value === date ? "bg-ink text-white" : "bg-ink/7 hover:bg-ink/12"
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
