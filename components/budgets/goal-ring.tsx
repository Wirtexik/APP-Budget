import { PiggyBank } from "lucide-react";

import { RollingNumber } from "@/components/glass/rolling-number";
import { cn } from "@/lib/utils";

/** Pierścień celu: ile już jest. Bez ustalonej kwoty (skarbonka) w środku stoi ikona. */
export function GoalRing({
  percent,
  className,
}: {
  percent: number | null;
  className?: string;
}) {
  const reached = percent !== null && percent >= 100;
  return (
    <span aria-hidden={percent === null} className={cn("relative mx-auto my-2.5 block w-[148px]", className)}>
      <svg viewBox="0 0 180 180" aria-hidden className="block w-full -rotate-90 fill-none">
        <circle cx="90" cy="90" r="78" strokeWidth="13" className="stroke-ink/12" />
        {percent !== null && percent > 0 && (
          <circle
            cx="90"
            cy="90"
            r="78"
            strokeWidth="13"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${Math.min(percent, 100)} 100`}
            className={cn("arc", reached ? "stroke-positive" : "stroke-ink")}
          />
        )}
      </svg>
      <span className="absolute inset-0 grid place-content-center text-[23px] leading-tight font-semibold tracking-[-0.03em] @max-[600px]:text-xl">
        {percent === null ? (
          <PiggyBank className="size-10" strokeWidth={1.5} />
        ) : (
          <span>
            <RollingNumber value={String(percent)} />%
          </span>
        )}
      </span>
    </span>
  );
}
