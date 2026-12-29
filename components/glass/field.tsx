import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/** Pole na szkle. */
export const FIELD_INPUT =
  "h-[50px] w-full min-w-0 rounded-2xl bg-white/60 px-4 text-base text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)] transition placeholder:text-ink-soft focus:bg-white/85 disabled:opacity-60";

/** Pole w oknie, na jednolitym tle. */
export const SHEET_INPUT =
  "h-[50px] w-full min-w-0 rounded-2xl bg-white px-4 text-base text-ink shadow-[inset_0_0_0_1px_var(--ink-line)] transition placeholder:text-ink-soft disabled:opacity-60";

/** Pole tekstowe z podpisem. */
export function Field({
  label,
  className = FIELD_INPUT,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm text-ink-soft">
      {label}
      <input className={className} {...props} />
    </label>
  );
}

/** Lista rozwijana z podpisem, w tym samym kształcie co pole. */
export function SelectField({
  label,
  className = FIELD_INPUT,
  children,
  ...props
}: ComponentProps<"select"> & { label: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm text-ink-soft">
      {label}
      <span className="relative min-w-0">
        <select
          className={cn(className, "cursor-pointer appearance-none truncate pr-10")}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-ink"
        />
      </span>
    </label>
  );
}
