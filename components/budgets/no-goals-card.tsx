import type { CSSProperties } from "react";

import { NewGoalButton } from "@/components/budgets/new-goal-button";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { cn } from "@/lib/utils";

/** Zamiast kart celów, dopóki nie ma żadnego; w tym samym rzędzie stoi pusta skarbonka. */
export function NoGoalsCard({ index }: { index: number }) {
  return (
    <section
      className={cn(SPAN.wide, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Cele</h2>
      <div className="grid justify-items-center gap-4 px-6 py-10 @max-[600px]:px-0 @max-[600px]:py-6 text-center">
        <p className="max-w-md text-[15px] text-ink-soft">
          Wakacje, laptop, poduszka finansowa. Podaj kwotę, a zobaczysz, ile już masz i ile
          brakuje. Odłożone pieniądze nie liczą się jako wydatek.
        </p>
        <NewGoalButton tone="dark" />
      </div>
    </section>
  );
}
