"use client";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import type { GoalDetails } from "@/components/budgets/goal-card";
import { GoalIcon } from "@/components/budgets/goal-icon";
import {
  PHONE_AMOUNT,
  PHONE_DETAILS,
  PHONE_ICON,
  PHONE_NAME,
  PHONE_ROW,
  PHONE_TEXT,
  ROW,
  ROW_BUTTON,
  ROW_ITEM,
  ROW_TEXT,
} from "@/components/transactions/row-style";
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
    <details className="glass-card rounded-[26px] p-5 @max-[600px]:rounded-[22px] @max-[600px]:p-4">
      <summary className="hit-44 cursor-pointer font-medium">Zakończone cele ({goals.length})</summary>
      <ul className="mt-3.5 grid grid-cols-1 gap-2">
        {goals.map((details) => {
          const { goal } = details;
          return (
            <li key={goal.id} className={ROW_ITEM}>
              <button
                type="button"
                onClick={() => openGoal(details)}
                className={cn(ROW, ROW_BUTTON, PHONE_ROW)}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-[38px] shrink-0 place-items-center rounded-full bg-white",
                    PHONE_ICON
                  )}
                >
                  <GoalIcon goal={goal} className="size-[18px]" />
                </span>
                <span className={cn(ROW_TEXT, PHONE_TEXT)}>
                  <span className={cn("block truncate font-medium", PHONE_NAME)}>{goal.name}</span>
                  <span className={cn("block text-[13px] text-ink-soft", PHONE_DETAILS)}>
                    zakończony {pastDayLabel(goal.closed_on ?? today, today)}
                  </span>
                </span>
                <span className={cn("text-right", PHONE_AMOUNT)}>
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
