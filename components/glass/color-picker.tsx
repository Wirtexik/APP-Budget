"use client";

import { useId } from "react";
import { Check } from "lucide-react";

import { PALETTE, isPaletteKey, type PaletteKey } from "@/lib/palette";
import { cn } from "@/lib/utils";

const COLORS: (PaletteKey | null)[] = [null, ...Object.keys(PALETTE).filter(isPaletteKey)];

/** Kolor krążka z ikoną: z palety albo bez koloru. */
export function ColorPicker({
  value,
  disabled,
  onChange,
}: {
  /** Klucz z bazy; nieznany znaczy „bez koloru”. */
  value: string | null;
  disabled: boolean;
  onChange: (color: PaletteKey | null) => void;
}) {
  const name = useId();
  const shown = isPaletteKey(value) ? value : null;
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">Kolor</legend>
      <div className="flex flex-wrap gap-2">
        {COLORS.map((key) => {
          const color = key && PALETTE[key];
          const label = color ? color.label : "Bez koloru";
          return (
            <label key={key ?? "brak"} title={label} className="hit-44 relative size-10">
              <input
                type="radio"
                name={name}
                aria-label={label}
                checked={key === shown}
                onChange={() => onChange(key)}
                className="peer block size-full cursor-pointer appearance-none rounded-full bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] transition-shadow checked:shadow-[0_0_0_2px_#f8f6f3,0_0_0_4px_var(--ink)]"
                style={color ? { backgroundColor: color.hex } : undefined}
              />
              <Check
                aria-hidden
                className={cn(
                  "pointer-events-none absolute inset-0 m-auto hidden size-[18px] peer-checked:block",
                  color && !color.ink && "text-white"
                )}
              />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
