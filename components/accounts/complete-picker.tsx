"use client";

import { cn } from "@/lib/utils";

const OPTIONS = [
  {
    value: true,
    label: "Tak, wszystko",
    hint: "Następne wpisy z dzisiejszą datą zmienią saldo bez pytania.",
  },
  {
    value: false,
    label: "Jeszcze nie",
    hint: "Przy wpisach z dzisiejszą datą aplikacja zapyta, kiedy były.",
  },
];

/**
 * Jedno pytanie przy wyrównaniu zamiast pytań przy każdym późniejszym wpisie. Na starcie
 * nic nie jest zaznaczone: od odpowiedzi zależy saldo.
 */
export function CompletePicker({
  value,
  disabled,
  onChange,
}: {
  value: boolean | null;
  disabled: boolean;
  onChange: (complete: boolean) => void;
}) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0">
      <legend className="mb-2 text-[15px] font-medium">
        Czy wszystko z dziś na tym koncie jest już wpisane?
      </legend>
      <div className="grid grid-cols-2 gap-2.5">
        {OPTIONS.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "grid cursor-pointer content-start gap-1 rounded-2xl p-4 text-left transition-colors",
                active
                  ? "bg-ink text-white"
                  : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
              )}
            >
              <span className="font-medium">{option.label}</span>
              <span className={cn("text-[13px]", active ? "text-white/80" : "text-ink-soft")}>
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
