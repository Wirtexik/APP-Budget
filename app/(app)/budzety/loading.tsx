import { GRID, SPAN } from "@/components/glass/grid";
import { cn } from "@/lib/utils";

const BLOCKS: [span: string, height: string][] = [
  [SPAN.full, "h-[420px]"],
  [SPAN.third, "h-[270px]"],
  [SPAN.third, "h-[270px]"],
  [SPAN.third, "h-[270px]"],
];

/** Zarys kart w czasie wczytywania. */
export default function BudgetsLoading() {
  return (
    <div role="status">
      <span className="sr-only">Wczytywanie…</span>
      <div className={GRID}>
        {BLOCKS.map(([span, height], i) => (
          <div key={i} className={cn("glass-card animate-pulse rounded-[26px]", span, height)} />
        ))}
      </div>
    </div>
  );
}
