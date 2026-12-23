"use client";

import { Plus } from "lucide-react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { glassButton } from "@/components/glass/button";

export function NewLimitButton({ tone }: { tone?: "dark" | "outline" }) {
  const { openNewLimit } = useBudgetEditor();
  return (
    <button type="button" onClick={openNewLimit} className={glassButton({ tone })}>
      <Plus aria-hidden />
      Nowy limit
    </button>
  );
}
