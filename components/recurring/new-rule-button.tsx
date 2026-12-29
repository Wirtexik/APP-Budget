"use client";

import { Plus } from "lucide-react";

import { glassButton } from "@/components/glass/button";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";

export function NewRuleButton() {
  const { openNewRule } = useRecurringEditor();
  return (
    <button type="button" onClick={() => openNewRule()} className={glassButton()}>
      <Plus aria-hidden />
      Nowa płatność
    </button>
  );
}
