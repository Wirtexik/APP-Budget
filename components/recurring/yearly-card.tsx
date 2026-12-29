import type { CSSProperties } from "react";

import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { RollingNumber } from "@/components/glass/rolling-number";
import { wholeZloty } from "@/lib/money";
import { yearlyTotal, type RuleView } from "@/lib/recurring-plan";
import { cn } from "@/lib/utils";

/** Tyle najdroższych płatności ma podpis; reszta idzie razem. */
const NAMED = 4;

/** Ile razem kosztują stałe płatności przez 12 miesięcy i co z tego jest największe. */
export function YearlyCard({ index, payments }: { index: number; payments: RuleView[] }) {
  const total = yearlyTotal(payments);
  const paid = payments.filter(({ yearly }) => yearly > 0);
  // Jedna płatność nie potrzebuje wiersza „pozostałe”.
  const named = paid.length > NAMED + 1 ? paid.slice(0, NAMED) : paid;
  const rest = yearlyTotal(paid.slice(named.length));

  return (
    <section
      data-tone="dark"
      className={cn(
        SPAN.wide,
        "rise glow-card glass-accent flex min-h-[270px] flex-col justify-center rounded-[26px] p-7 text-white @max-[600px]:min-h-0 @max-[600px]:p-5"
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-sm text-white/80">W ciągu 12 miesięcy zapłacisz</h2>
      <p className="mt-1 text-[clamp(38px,5cqi,60px)] leading-tight font-semibold tracking-[-0.04em] whitespace-nowrap">
        <RollingNumber value={wholeZloty(total)} /> zł
      </p>
      <p className="text-sm text-white/80">średnio {wholeZloty(total / 12)} zł miesięcznie</p>
      <div aria-hidden className="mt-[22px] mb-3.5 flex h-2.5 gap-[3px]">
        {paid.map(({ rule, yearly }, i) => (
          <span
            key={rule.id}
            className="min-w-1 rounded-[5px]"
            style={{
              flexGrow: yearly,
              backgroundColor: `rgb(255 255 255 / ${Math.max(1 - i * 0.13, 0.22)})`,
            }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-[22px] gap-y-1.5 text-sm text-white/80">
        {named.map(({ rule, title, yearly }) => (
          <li key={rule.id}>
            {title}{" "}
            <b className="font-semibold whitespace-nowrap text-white tabular-nums">
              {wholeZloty(yearly)} zł
            </b>
          </li>
        ))}
        {rest > 0 && (
          <li>
            pozostałe{" "}
            <b className="font-semibold whitespace-nowrap text-white tabular-nums">
              {wholeZloty(rest)} zł
            </b>
          </li>
        )}
      </ul>
    </section>
  );
}
