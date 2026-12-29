"use client";

import { cn } from "@/lib/utils";

/** Wybór jednej z kilku opcji obok siebie. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  solid = false,
  className,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Na jednolitym tle okna zamiast na szkle. */
  solid?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex w-full rounded-full p-1",
        solid ? "bg-ink/7" : "bg-white/50 sm:w-fit",
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "hit-44 h-9 flex-1 cursor-pointer rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-200",
              active ? "bg-ink text-white" : "hover:bg-white/60"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
