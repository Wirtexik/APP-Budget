"use client";

import { Check } from "lucide-react";

import { Tip } from "@/components/glass/tip";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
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
      className="group/tip relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-white hover:text-ink"
    >
      <Check aria-hidden className="size-[18px]" />
      <Tip align="end">{label}</Tip>
    </button>
  );
}
