"use client";

import { Check } from "lucide-react";

import { Tip } from "@/components/glass/tip";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
import { ACTION_BUTTON } from "@/components/recurring/rule-grid";
import type { Entry } from "@/lib/budget";
import type { RuleView } from "@/lib/recurring-plan";

/** Zapisuje najbliższy termin wcześniej, zanim zrobi to aplikacja. */
export function PayRule({ view, last }: { view: RuleView; last: Entry | undefined }) {
  const { openPay } = useRecurringEditor();
  const label = view.category?.type === "przychod" ? "Wpłynęło" : "Zapłacone";
  return (
    <button
      type="button"
      aria-label={`${label}: ${view.title}`}
      onClick={() => openPay(view, last)}
      className={ACTION_BUTTON}
    >
      <Check aria-hidden className="size-[18px]" />
      <Tip align="end">{label}</Tip>
    </button>
  );
}
