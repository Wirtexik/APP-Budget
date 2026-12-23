"use client";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import type { GoalDetails } from "@/components/budgets/goal-card";
import { GoalIcon } from "@/components/budgets/goal-icon";
import { ROW, ROW_BUTTON, ROW_ITEM } from "@/components/transactions/row-style";
import { toGrosze } from "@/lib/budget";
import { pastDayLabel } from "@/lib/dashboard";
import { moveAmount } from "@/lib/goals";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Ile razem odłożono, zanim cel się skończył. */
const collected = ({ goal, moves }: GoalDetails) =>
  moves.reduce((sum, move) => sum + Math.max(0, moveAmount(move)), toGrosze(goal.opening_amount));

/** Zakończone cele z historią; każdy można wznowić. */
export function ClosedGoals({ goals, today }: { goals: GoalDetails[]; today: string }) {
  const { openGoal } = useBudgetEditor();
  return (
    <details className="glass-card rounded-[26px] p-5">
      <summary className="cursor-pointer font-medium">Zakończone cele ({goals.length})</summary>
      <ul className="mt-3.5 grid grid-cols-1 gap-2">
        {goals.map((details) => {
          const { goal } = details;
          return (
            <li key={goal.id} className={ROW_ITEM}>
              <button
                type="button"
                onClick={() => openGoal(details)}
                className={cn(ROW, ROW_BUTTON)}
              >
                <span
                  aria-hidden
                  className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white"
                >
                  <GoalIcon goal={goal} className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{goal.name}</span>
                  <span className="block text-[13px] text-ink-soft">
                    zakończony {pastDayLabel(goal.closed_on ?? today, today)}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold whitespace-nowrap tabular-nums">
                    {money(collected(details))}
                  </span>
                  <span className="block text-[13px] text-ink-soft">odłożone razem</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
