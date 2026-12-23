import { GRID, SPAN } from "@/components/glass/grid";
import { cn } from "@/lib/utils";

const BLOCKS: [span: string, height: string][] = [
  [SPAN.wide, "h-56"],
  [SPAN.side, "h-56"],
  [SPAN.full, "h-40"],
];

/** Zarys kart w czasie wczytywania. */
export default function FriendsLoading() {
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
