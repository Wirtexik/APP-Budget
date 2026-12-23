import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const ALIGN = {
  center: "left-1/2 -translate-x-1/2",
  start: "left-0",
  end: "right-0",
};

/**
 * Dymek nad elementem, widoczny pod kursorem i przy fokusie. Rodzic potrzebuje
 * klas `group/tip relative`. To tylko dodatek dla oka: tę samą treść element
 * musi mieć w `aria-label` albo obok.
 */
export function Tip({
  children,
  align = "center",
  className,
}: {
  children: ReactNode;
  /** Przy krawędzi widoku dymek rośnie do środka, żeby się nie uciął. */
  align?: keyof typeof ALIGN;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-56 rounded-xl bg-ink px-3 py-2 text-left text-[13px] leading-snug font-normal whitespace-pre-line text-white opacity-0 shadow-[0_10px_24px_-10px_rgb(0_0_0/0.6)] transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100",
        ALIGN[align],
        className
      )}
    >
      {children}
    </span>
  );
}
