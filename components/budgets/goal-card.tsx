"use client";

import type { CSSProperties } from "react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { GoalIcon } from "@/components/budgets/goal-icon";
import { GoalRing } from "@/components/budgets/goal-ring";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { goalAmounts, goalDeadline, goalPercent, goalStatus, type SavedGoal } from "@/lib/goals";
import { piggyBankMeta, type PiggyBankSummary } from "@/lib/piggy-bank";
import type { Transfer } from "@/lib/transfers";
import { cn } from "@/lib/utils";

export interface GoalDetails {
  goal: SavedGoal;
  /** Wpłaty i wypłaty tego celu, od najnowszych. */
  moves: Transfer[];
  /** Tylko dla skarbonki: bieżąca zawartość i rozbite wcześniej. */
  piggy: PiggyBankSummary | null;
}

/** Cel z pierścieniem; kliknięcie otwiera wpłaty, historię i edycję. */
export function GoalCard({
  index,
  details,
  today,
}: {
  index: number;
  details: GoalDetails;
  today: string;
}) {
  const { openGoal } = useBudgetEditor();
  const { goal, piggy } = details;
  const percent = goalPercent(goal);
  const status = goalStatus(goal) ?? (piggy && piggyBankMeta(piggy.current, today)) ?? "pusta";
  const deadline = goalDeadline(goal, today);

  return (
    <button
      type="button"
      onClick={() => openGoal(details)}
      className={cn(
        SPAN.third,
        "rise glow-card glass-card flex cursor-pointer flex-col items-center rounded-[26px] p-5 text-center transition-transform duration-[450ms] ease-spring hover:-translate-y-1"
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <span className="flex max-w-full items-center gap-2 text-lg font-semibold tracking-[-0.01em]">
        <GoalIcon goal={goal} className="size-[18px] shrink-0" />
        <span title={goal.name} className="truncate">
          {goal.name}
        </span>
      </span>
      <span
        className={cn(
          "text-sm",
          percent !== null && percent >= 100 ? "font-medium text-positive" : "text-ink-soft"
        )}
      >
        {status}
      </span>
      <GoalRing percent={percent} />
      <span className="tabular-nums">{goalAmounts(goal)}</span>
      {deadline && <span className="mt-0.5 text-[13px] text-ink-soft">{deadline}</span>}
    </button>
  );
}
