import type { CSSProperties } from "react";

import { LimitRow } from "@/components/budgets/limit-row";
import { NewLimitButton } from "@/components/budgets/new-limit-button";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { limitPlan, type LimitStatus } from "@/lib/limits";
import { wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Limity bieżącego miesiąca z paskami wykorzystania. */
export function LimitsCard({ index, limits }: { index: number; limits: LimitStatus[] }) {
  const { spending } = limitPlan(limits);
  return (
    <section
      className={cn(SPAN.full, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Limity kategorii</h2>
      {spending && (
        <p className="text-sm text-ink-soft">
          Wydane {wholeZloty(spending.used)} z {wholeZloty(spending.limit)} zł
        </p>
      )}
      {limits.length > 0 ? (
        <ul className="mt-[9px] grid grid-cols-1">
          {limits.map((status, i) => (
            <LimitRow key={status.category.id} index={i} status={status} />
          ))}
        </ul>
      ) : (
        <div className="grid justify-items-center gap-4 px-6 py-10 @max-[600px]:px-0 @max-[600px]:py-6 text-center">
          <p className="max-w-md text-[15px] text-ink-soft">
            Wybierz kategorię i kwotę na miesiąc. Zobaczysz tu, ile jeszcze zostało, a na
            Pulpicie, ile wypada na dzień.
          </p>
          <NewLimitButton />
        </div>
      )}
    </section>
  );
}
