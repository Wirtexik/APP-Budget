import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const ALIGN = {
  center: "left-1/2 -translate-x-1/2",
  start: "left-0",
  end: "right-0",
};

/**
 * Wykres na telefonie: dymek jest dużo szerszy od słupków, więc rośnie w stronę środka karty.
 * Wynik idzie do `className`, bo na komputerze dymek stoi tak, jak mówi `align`.
 */
export function phoneAlign(index: number, count: number): string {
  const place = (index + 0.5) / count;
  if (place < 0.35) return "@max-[600px]:right-auto @max-[600px]:left-0 @max-[600px]:translate-x-0";
  if (place > 0.6) return "@max-[600px]:right-0 @max-[600px]:left-auto @max-[600px]:translate-x-0";
  return "@max-[600px]:right-auto @max-[600px]:left-1/2 @max-[600px]:-translate-x-1/2";
}

/**
 * Dymek nad elementem, widoczny pod kursorem i przy fokusie. Rodzic potrzebuje
 * klas `group/tip relative`. To tylko dodatek dla oka: tę samą treść element
 * musi mieć w `aria-label` albo obok.
 */
export function Tip({
  children,
  align = "center",
  onTap = false,
  className,
}: {
  children: ReactNode;
  /** Przy krawędzi widoku dymek rośnie do środka, żeby się nie uciął. */
  align?: keyof typeof ALIGN;
  /** Pokazuje się też po dotknięciu. Element musi wtedy przyjmować fokus (`tabIndex`). */
  onTap?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-56 rounded-xl bg-ink px-3 py-2 text-left text-[13px] leading-snug font-normal whitespace-pre-line text-white opacity-0 shadow-[0_10px_24px_-10px_rgb(0_0_0/0.6)] transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100",
        onTap && "pointer-coarse:group-focus/tip:opacity-100",
        ALIGN[align],
        className
      )}
    >
      {children}
    </span>
  );
}
