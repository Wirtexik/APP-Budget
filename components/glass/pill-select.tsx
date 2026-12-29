import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/** Lista rozwijana na szkle, w kształcie przycisku; nazwę dla czytnika ekranu daje `aria-label`. */
export function PillSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className={cn("relative", className)}>
      <select
        className="h-11 w-full cursor-pointer appearance-none truncate rounded-full bg-white/50 pr-10 pl-[18px] text-[15px] font-medium text-ink pointer-coarse:text-base shadow-[inset_0_0_0_1px_rgb(255_255_255/0.5)] transition-colors hover:bg-white/70"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2"
      />
    </span>
  );
}
