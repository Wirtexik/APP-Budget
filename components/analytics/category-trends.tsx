import type { ReactNode } from "react";
import Link from "next/link";

import { MiniBars } from "@/components/analytics/mini-bars";
import {
  ROW_AMOUNT,
  ROW_ICON,
  ROW_NAME,
  SECOND_LINE,
  TWO_LINES,
} from "@/components/analytics/two-line-row";
import { CategoryIcon } from "@/components/glass/category-icon";
import { ChangeTag } from "@/components/glass/change-tag";
import type { CategoryTrend, Trend } from "@/lib/analytics";
import { changePercent } from "@/lib/dashboard";
import { expensesHref } from "@/lib/history-query";
import { wholeMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** W węższym oknie najpierw kurczą się słupki, a dopiero potem nazwa. */
const ROW = cn(
  "grid grid-cols-[38px_minmax(0,1.1fr)_minmax(0,1fr)_74px_74px_64px] items-center gap-2.5 px-2 @min-[1100px]:grid-cols-[38px_minmax(0,1fr)_172px_84px_84px_66px] @min-[1100px]:gap-3.5",
  TWO_LINES
);

/** Na najwęższym telefonie słupki ustępują miejsca liczbom. */
const PHONE_BARS = "@max-[600px]:max-w-[72px] @max-[600px]:min-w-0 @max-[600px]:flex-[1_1_44px]";

function Numbers({
  trend: { total, before, months },
  month,
  beforeShort,
}: {
  trend: Trend;
  month: string;
  beforeShort: string;
}) {
  const change = changePercent(total, before);
  return (
    <>
      <MiniBars months={months} month={month} className={cn(SECOND_LINE, PHONE_BARS)} />
      <span className={ROW_AMOUNT}>{wholeMoney(total)}</span>
      {/* Na telefonie razem: gdy nie mieszczą się obok słupków, schodzą niżej obie. */}
      <span
        className={cn(
          SECOND_LINE,
          "contents @max-[600px]:ml-auto @max-[600px]:flex @max-[600px]:items-center @max-[600px]:gap-2"
        )}
      >
        <span className="text-right text-sm whitespace-nowrap text-ink-soft tabular-nums @max-[600px]:text-[13px] @max-[600px]:font-normal">
          <span className="sr-only @max-[600px]:not-sr-only">{beforeShort}: </span>
          {wholeMoney(before)}
        </span>
        <span className="text-right whitespace-nowrap @max-[600px]:flex">
          {change !== null ? (
            <ChangeTag change={change} goodWhenUp={false} />
          ) : (
            <span className="rounded-xl bg-white/75 px-[9px] py-[3px] text-[13px] font-semibold text-ink-soft">
              nowe
            </span>
          )}
        </span>
      </span>
    </>
  );
}

/** Kategorie z trendem i zmianą wobec poprzedniego miesiąca. */
export function CategoryTrends({
  categories,
  all,
  month,
  totalLabel,
  beforeLabel,
  beforeShort,
  range,
}: {
  /** Od największej. */
  categories: CategoryTrend[];
  all: Trend;
  /** `RRRR-MM`, ostatni słupek trendu. */
  month: string;
  /** Nagłówki kolumn: „do dziś” i „do 23.11”. */
  totalLabel: string;
  beforeLabel: string;
  /** Przed kwotą w wierszu na telefonie i dla czytnika: „do 23.11” albo „lis”. */
  beforeShort: string;
  range: { from: string; to: string };
}) {
  const head = (text: string, right = true): ReactNode => (
    <span className={cn(right && "text-right")}>{text}</span>
  );
  return (
    <div className="mt-3">
      <div aria-hidden className={cn(ROW, "pb-1.5 text-[13px] whitespace-nowrap text-ink-soft @max-[600px]:hidden")}>
        <span />
        <span />
        {head("ostatnie 12 miesięcy", false)}
        {head(totalLabel)}
        {head(beforeLabel)}
        {head("zmiana")}
      </div>
      <ul className="grid grid-cols-1 @max-[600px]:[&>li:first-child]:border-t-0">
        {categories.map(({ category, ids, ...trend }) => (
          <li key={category.id} className="border-t border-ink-line">
            <Link
              href={expensesHref(range, { categoryIds: ids })}
              className={cn(ROW, "rounded-xl py-[9px] transition-colors hover:bg-white/50")}
            >
              <CategoryIcon category={category} className={ROW_ICON} />
              <span
                title={category.name.trim()}
                className={cn(ROW_NAME, "font-medium")}
              >
                {category.name.trim()}
              </span>
              <Numbers trend={trend} month={month} beforeShort={beforeShort} />
            </Link>
          </li>
        ))}
        <li className={cn(ROW, "border-t border-ink-line py-[9px] font-semibold")}>
          <span className="@max-[600px]:hidden" />
          <span className={ROW_NAME}>Razem</span>
          <Numbers trend={all} month={month} beforeShort={beforeShort} />
        </li>
      </ul>
    </div>
  );
}
