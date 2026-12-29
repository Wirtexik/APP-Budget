"use client";

import { Plus } from "lucide-react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { glassButton } from "@/components/glass/button";
import { cn } from "@/lib/utils";

export function NewLimitButton({
  tone,
  className,
}: {
  tone?: "dark" | "outline";
  className?: string;
}) {
  const { openNewLimit } = useBudgetEditor();
  return (
    <button type="button" onClick={openNewLimit} className={cn(glassButton({ tone }), className)}>
      <Plus aria-hidden />
      Nowy limit
    </button>
  );
}
