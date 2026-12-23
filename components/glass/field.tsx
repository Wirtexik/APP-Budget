import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Pole tekstowe z podpisem. */
export function Field({ label, className, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="grid gap-1.5 text-sm text-ink-soft">
      {label}
      <input
        className={cn(
          "h-[50px] w-full rounded-2xl bg-white/60 px-4 text-base text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)] transition focus:bg-white/85 disabled:opacity-60",
          className
        )}
        {...props}
      />
    </label>
  );
}
