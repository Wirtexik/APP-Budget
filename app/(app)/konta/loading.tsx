import { GRID, SPAN } from "@/components/glass/grid";
import { cn } from "@/lib/utils";

const BLOCKS: [span: string, height: string][] = [
  [SPAN.side, "h-32"],
  [`${SPAN.third} @max-[600px]:col-span-12`, "h-32 @max-[600px]:h-[72px]"],
  [`${SPAN.third} @max-[600px]:col-span-12`, "h-32 @max-[600px]:h-[72px]"],
  [SPAN.wide, "h-52 @max-[600px]:h-[390px]"],
  [SPAN.side, "h-52"],
];

/** Zarys kart w czasie wczytywania. */
export default function AccountsLoading() {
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
