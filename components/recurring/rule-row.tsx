"use client";

import { PayRule } from "@/components/recurring/pay-rule";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
import { ACTIONS, RULE_GRID } from "@/components/recurring/rule-grid";
import { ToggleRule } from "@/components/recurring/toggle-rule";
import { toGrosze, type Entry } from "@/lib/budget";
import { FALLBACK_ICON, categoryStyle } from "@/lib/category-style";
import { shortMoney, shortSignedMoney, wholeZloty } from "@/lib/money";
import { describeLeft, describeTerm, nextLabel, type RuleView } from "@/lib/recurring-plan";
import { cn } from "@/lib/utils";

/** Stała płatność na liście; kliknięcie otwiera edycję. */
export function RuleRow({
  view,
  last,
  account,
  today,
}: {
  view: RuleView;
  /** Ostatni wpis z tej płatności. */
  last: Entry | undefined;
  /** Nazwa konta; undefined, gdy kont nie udało się wczytać. */
  account: string | undefined;
  today: string;
}) {
  const { openRule } = useRecurringEditor();
  const { rule, category, title, status, yearly } = view;
  const Icon = category ? categoryStyle(category).icon : FALLBACK_ICON;
  const income = category?.type === "przychod";
  const amount = toGrosze(rule.amount);
  const when = nextLabel(view, today);
  const details = [describeTerm(rule), describeLeft(rule), account].filter(Boolean).join(" · ");

  return (
    <li className="flex items-center border-t border-ink-line first:border-t-0">
      <button
        type="button"
        onClick={() => openRule(rule)}
        className={cn(
          RULE_GRID,
          "cursor-pointer rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/50",
          status !== "active" && "text-ink-soft"
        )}
      >
        <span aria-hidden className="grid size-[38px] place-items-center rounded-full bg-white">
          <Icon className={cn("size-[18px]", status !== "active" && "opacity-60")} />
        </span>
        <span className="min-w-0">
          <span title={title} className="block truncate font-medium">
            {title}
          </span>
          <span className="block truncate text-[13px] text-ink-soft">
            {details}
            <span className="@min-[860px]:hidden"> · {when}</span>
          </span>
        </span>
        <span className="hidden text-sm text-ink-soft @min-[860px]:block">
          <span className="sr-only">Następna: </span>
          {when}
        </span>
        <span
          className={cn(
            "text-right font-semibold whitespace-nowrap tabular-nums",
            income && status === "active" && "text-positive"
          )}
        >
          {/* Odkładanie do skarbonki nie jest ani wydatkiem, ani przychodem. */}
          {status === "active" && category ? shortSignedMoney(income ? amount : -amount) : shortMoney(amount)}
        </span>
        <span className="hidden text-right whitespace-nowrap tabular-nums @min-[860px]:block">
          {yearly > 0 && (
            <>
              <span className="sr-only">Przez 12 miesięcy: </span>
              {wholeZloty(yearly)} zł
            </>
          )}
        </span>
        <span className="sr-only">Edytuj</span>
      </button>
      <span className={cn(ACTIONS, "flex justify-end")}>
        {status === "active" && <PayRule view={view} last={last} />}
        {status !== "finished" && <ToggleRule view={view} />}
      </span>
    </li>
  );
}
