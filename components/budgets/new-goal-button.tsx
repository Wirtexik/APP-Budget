"use client";

import { Plus } from "lucide-react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { glassButton } from "@/components/glass/button";

export function NewGoalButton({ tone = "light" }: { tone?: "dark" | "light" }) {
  const { openNewGoal } = useBudgetEditor();
  return (
    <button type="button" onClick={openNewGoal} className={glassButton({ tone })}>
      <Plus aria-hidden />
      Nowy cel
    </button>
  );
}
