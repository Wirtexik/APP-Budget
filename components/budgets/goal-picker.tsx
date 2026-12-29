"use client";

import { GoalIcon } from "@/components/budgets/goal-icon";
import { sheetChip } from "@/components/glass/chip";
import type { Id } from "@/lib/budget";
import type { Goal, GoalRef } from "@/lib/goals";

export type GoalChoice = GoalRef & Partial<Pick<Goal, "is_piggy">>;

/** Cel wpłaty jako przyciski. Z jednym celem nie ma czego wybierać, ale widać, który to. */
export function GoalPicker({
  goals,
  value,
  disabled,
  onChange,
}: {
  goals: GoalChoice[];
  value: Id | null;
  disabled: boolean;
  onChange: (id: Id) => void;
}) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">Cel</legend>
      <div className="flex flex-wrap gap-2">
        {goals.map((goal) => {
          const active = goal.id === value;
          return (
            <button
              key={goal.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(goal.id)}
              className={sheetChip(active)}
            >
              <GoalIcon goal={goal} />
              <span className="truncate">{goal.name}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
