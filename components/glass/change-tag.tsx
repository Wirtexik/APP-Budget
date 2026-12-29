import { cn } from "@/lib/utils";

/** Zmiana wobec poprzedniego miesiąca: „+6%”. */
export function ChangeTag({
  change,
  goodWhenUp,
}: {
  /** W procentach. */
  change: number;
  /** Czy wzrost to dobra wiadomość (przychody tak, wydatki nie). */
  goodWhenUp: boolean;
}) {
  return (
    <span
      className={cn(
        "rounded-xl bg-white/75 px-[9px] py-[3px] text-[13px] leading-snug font-semibold text-ink-soft",
        change !== 0 && (change > 0 === goodWhenUp ? "text-positive" : "text-danger")
      )}
    >
      {change > 0 ? "+" : change < 0 ? "−" : ""}
      {Math.abs(change)}%
      <span className="sr-only"> wobec poprzedniego miesiąca</span>
    </span>
  );
}
