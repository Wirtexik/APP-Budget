"use client";

import { cn } from "@/lib/utils";

/** Przełącznik z podpisem; całość jest klikalna. */
export function Switch({
  label,
  checked,
  onChange,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-full px-1 text-[15px] font-medium whitespace-nowrap",
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative h-5 w-[34px] rounded-full transition-colors duration-200",
          checked ? "bg-ink" : "bg-ink/25"
        )}
      >
        <span
          className={cn(
            "absolute top-[3px] left-[3px] size-3.5 rounded-full bg-white transition-transform duration-300 ease-spring",
            checked && "translate-x-3.5"
          )}
        />
      </span>
      {label}
    </button>
  );
}
