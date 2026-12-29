"use client";

import { useId } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Ikona z listy: konto, cel albo kategoria. To zwykłe pola wyboru, więc Tab zatrzymuje się
 * na całej liście raz, a dalej chodzą po niej strzałki.
 */
export function IconPicker<K extends string>({
  icons,
  value,
  disabled,
  onChange,
}: {
  icons: Record<K, { icon: LucideIcon; label: string }>;
  value: K;
  disabled: boolean;
  onChange: (icon: K) => void;
}) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">Ikona</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(icons) as K[]).map((key) => {
          const { icon: Icon, label } = icons[key];
          return (
            <label key={key} title={label} className="hit-44 relative size-10">
              <input
                type="radio"
                name={name}
                aria-label={label}
                checked={key === value}
                onChange={() => onChange(key)}
                className="peer block size-full cursor-pointer appearance-none rounded-full bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] checked:bg-ink checked:shadow-none not-checked:hover:bg-ink/5"
              />
              <Icon
                aria-hidden
                className="pointer-events-none absolute inset-0 m-auto size-[18px] peer-checked:text-white"
              />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
