import { GRID, SPAN } from "@/components/dashboard/grid";
import { cn } from "@/lib/utils";

const BLOCKS: [span: string, height: string, count: number][] = [
  [SPAN.wide, "h-[384px]", 1],
  [SPAN.side, "h-[384px]", 1],
  [SPAN.tile, "h-[182px]", 4],
  [SPAN.quick, "h-[62px]", 6],
  [SPAN.wide, "h-[456px]", 1],
  [SPAN.side, "h-[456px]", 1],
];

/** Zarys kart w czasie wczytywania, w tych samych miejscach co prawdziwe. */
export default function DashboardLoading() {
  return (
    <div role="status">
      <span className="sr-only">Wczytywanie…</span>
      <div className={GRID}>
        {BLOCKS.flatMap(([span, height, count], group) =>
          Array.from({ length: count }, (_, i) => (
            <div
              key={`${group}-${i}`}
              className={cn("glass-card animate-pulse rounded-[26px]", span, height)}
            />
          ))
        )}
      </div>
    </div>
  );
}
