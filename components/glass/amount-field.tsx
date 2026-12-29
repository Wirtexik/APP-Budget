"use client";

import { sanitizeAmountInput, sanitizeBalanceInput } from "@/lib/amount-input";

/** Duża kwota na górze formularza; dostaje fokus po otwarciu okna. */
export function AmountField({
  label = "Kwota w złotych",
  showLabel = false,
  value,
  disabled,
  signed = false,
  onChange,
}: {
  label?: string;
  /** Gdy z samego okna nie wynika, co to za kwota. */
  showLabel?: boolean;
  value: string;
  disabled: boolean;
  /** Saldo może być ujemne. */
  signed?: boolean;
  onChange: (value: string) => void;
}) {
  const clean = signed ? sanitizeBalanceInput : sanitizeAmountInput;
  return (
    <label className="grid">
      <span className={showLabel ? "text-sm text-ink-soft" : "sr-only"}>{label}</span>
      <span className="flex items-baseline gap-2 border-b border-ink-line pb-2 focus-within:border-ink">
        <input
          data-autofocus
          data-bare
          inputMode={signed ? undefined : "decimal"}
          autoComplete="off"
          enterKeyHint="next"
          placeholder="0,00"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(clean(e.target.value))}
          className="w-full min-w-0 bg-transparent text-[44px] leading-tight font-semibold tracking-[-0.04em] tabular-nums placeholder:text-ink/25"
        />
        <span aria-hidden className="text-2xl font-medium text-ink-soft">
          zł
        </span>
      </span>
    </label>
  );
}
