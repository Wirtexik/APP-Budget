"use client";

import { Check } from "lucide-react";

import { glassButton } from "@/components/glass/button";
import { CategoryIcon } from "@/components/glass/category-icon";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
import {
  COMPACT_ROW,
  COMPACT_TEXT,
  ROW,
  ROW_BUTTON,
  ROW_ITEM,
} from "@/components/transactions/row-style";
import type { Entry } from "@/lib/budget";
import type { TermRow as Term } from "@/lib/calendar";
import { signedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Termin stałej płatności, który dopiero będzie; kliknięcie otwiera jej edycję. */
export function TermRow({
  row: { term, total, nearest },
  last,
}: {
  row: Term;
  /** Ostatni wpis z tej płatności. */
  last: Entry | undefined;
}) {
  const { openRule, openPay } = useRecurringEditor();
  const { rule, category, title } = term;
  const income = category?.type === "przychod";

  return (
    <li className={ROW_ITEM}>
      <button
        type="button"
        onClick={() => openRule(rule)}
        className={cn(ROW, ROW_BUTTON, COMPACT_ROW)}
      >
        <CategoryIcon category={category} />
        <span className={COMPACT_TEXT}>
          <span className="block leading-tight font-medium">{title}</span>
          <span className="block text-[13px] leading-snug text-ink-soft">
            {income ? "stały wpływ" : "stała płatność"}
          </span>
        </span>
        <span
          className={cn(
            "ml-auto font-semibold whitespace-nowrap tabular-nums",
            income && "text-positive"
          )}
        >
          {signedMoney(income ? total : -total)}
        </span>
        <span className="sr-only">Edytuj</span>
      </button>
      {nearest && (
        <div className="px-[11px] pb-[11px]">
          <button
            type="button"
            aria-label={`${income ? "Wpłynęło" : "Zapłacone"}: ${title}`}
            onClick={() => openPay(term, last)}
            className={cn(glassButton({ tone: "light" }), "hit-44 h-9 w-full text-sm")}
          >
            <Check aria-hidden />
            {income ? "Wpłynęło" : "Zapłacone"}
          </button>
        </div>
      )}
    </li>
  );
}
