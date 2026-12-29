"use client";

import { CategoryIcon } from "@/components/glass/category-icon";
import { PayRule } from "@/components/recurring/pay-rule";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
import { ACTIONS, RULE_GRID } from "@/components/recurring/rule-grid";
import { ToggleRule } from "@/components/recurring/toggle-rule";
import {
  PHONE_AMOUNT,
  PHONE_DETAILS,
  PHONE_ICON,
  PHONE_NAME,
  PHONE_ROW,
  PHONE_TEXT,
} from "@/components/transactions/row-style";
import { toGrosze, type Entry } from "@/lib/budget";
import { shortMoney, shortSignedMoney, wholeZloty } from "@/lib/money";
import { describeLeft, describeTerm, nextLabel, type RuleView } from "@/lib/recurring-plan";
import { cn } from "@/lib/utils";

/**
 * Stała płatność na liście; kliknięcie otwiera edycję. W telefonie ma trzy linie: nazwę
 * z kwotą, szczegóły i najbliższy termin, a obok niego leżą przyciski, które go dotyczą.
 */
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
  const income = category?.type === "przychod";
  const amount = toGrosze(rule.amount);
  const when = nextLabel(view, today);
  const details = [describeTerm(rule), describeLeft(rule), account].filter(Boolean).join(" · ");

  return (
    <li className="flex items-center border-t border-ink-line first:border-t-0 @max-[600px]:relative">
      <button
        type="button"
        onClick={() => openRule(rule)}
        className={cn(
          RULE_GRID,
          "cursor-pointer rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/50",
          PHONE_ROW,
          "@max-[600px]:flex @max-[600px]:gap-x-3 @max-[600px]:pt-3 @max-[600px]:pr-0 @max-[600px]:pb-1.5 @max-[600px]:pl-[50px]",
          status !== "active" && "text-ink-soft"
        )}
      >
        <CategoryIcon
          category={category}
          className={cn(
            PHONE_ICON,
            "@max-[600px]:top-3 @max-[600px]:left-0",
            status !== "active" && "opacity-60"
          )}
        />
        <span className={cn("min-w-0", PHONE_TEXT)}>
          <span title={title} className={cn("block truncate font-medium", PHONE_NAME)}>
            {title}
          </span>
          <span className={cn("block truncate text-[13px] text-ink-soft", PHONE_DETAILS)}>
            {details}
            <span className="@max-[600px]:hidden @min-[860px]:hidden"> · {when}</span>
          </span>
        </span>
        <span
          className={cn(
            "hidden text-sm text-ink-soft @min-[860px]:block",
            "@max-[600px]:order-4 @max-[600px]:flex @max-[600px]:min-h-[52px] @max-[600px]:basis-full @max-[600px]:flex-wrap @max-[600px]:content-center @max-[600px]:pr-[104px]",
            status === "active" && "@max-[600px]:text-ink"
          )}
        >
          {status === "active" && <span className="sr-only @max-[600px]:not-sr-only">Następna:&nbsp;</span>}
          {when}
        </span>
        <span
          className={cn(
            "text-right font-semibold whitespace-nowrap tabular-nums",
            PHONE_AMOUNT,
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
      <span
        className={cn(
          ACTIONS,
          "flex justify-end @max-[600px]:absolute @max-[600px]:right-0 @max-[600px]:bottom-2.5 @max-[600px]:w-auto @max-[600px]:gap-2"
        )}
      >
        {status === "active" && <PayRule view={view} last={last} />}
        {status !== "finished" && <ToggleRule view={view} />}
      </span>
    </li>
  );
}
