import type { DotKind } from "@/lib/calendar";
import { cn } from "@/lib/utils";

/** Tyle kropek mieści się w rzędzie. */
const MAX = 4;

const COLOR: Record<DotKind, string> = {
  expense: "bg-chart-expense",
  income: "bg-chart-income",
  moved: "bg-ink/38",
  /** Zaplanowane mają sam obrys, tak jak wpisy w kratce na komputerze. */
  planned: "shadow-[inset_0_0_0_1.5px_var(--ink)]",
};

export function Dot({ kind }: { kind: DotKind }) {
  return <i aria-hidden className={cn("size-1.5 shrink-0 rounded-full", COLOR[kind])} />;
}

/** Co jest danego dnia, w telefonie: po kropce na wiersz. */
export function DayDots({ kinds }: { kinds: DotKind[] }) {
  return (
    <span className="mt-auto hidden min-h-1.5 gap-[3px] @max-[600px]:flex">
      {kinds.slice(0, MAX).map((kind, i) => (
        <Dot key={i} kind={kind} />
      ))}
    </span>
  );
}
