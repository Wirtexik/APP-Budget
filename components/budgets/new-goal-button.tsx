"use client";

import { Plus } from "lucide-react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { glassButton } from "@/components/glass/button";
import { cn } from "@/lib/utils";

export function NewGoalButton({
  tone = "light",
  className,
}: {
  tone?: "dark" | "light";
  className?: string;
}) {
  const { openNewGoal } = useBudgetEditor();
  return (
    <button type="button" onClick={openNewGoal} className={cn(glassButton({ tone }), className)}>
      <Plus aria-hidden />
      Nowy cel
    </button>
  );
}
