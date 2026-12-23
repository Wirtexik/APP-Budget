import type { ReactNode } from "react";
import Link from "next/link";

import { CategoryIcon } from "@/components/analytics/category-icon";
import { MiniBars } from "@/components/analytics/mini-bars";
import { ChangeTag } from "@/components/glass/change-tag";
import type { CategoryTrend, Trend } from "@/lib/analytics";
import { changePercent } from "@/lib/dashboard";
import { expensesHref } from "@/lib/history-query";
import { wholeMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** W węższym oknie najpierw kurczą się słupki, a dopiero potem nazwa. */
const ROW =
  "grid grid-cols-[38px_minmax(0,1.1fr)_minmax(0,1fr)_74px_74px_64px] items-center gap-2.5 px-2 @min-[1100px]:grid-cols-[38px_minmax(0,1fr)_172px_84px_84px_66px] @min-[1100px]:gap-3.5";

function Numbers({
  trend: { total, before, months },
  month,
  beforeLabel,
}: {
  trend: Trend;
  month: string;
  beforeLabel: string;
}) {
  const change = changePercent(total, before);
  return (
    <>
      <MiniBars months={months} month={month} />
      <span className="text-right whitespace-nowrap tabular-nums">{wholeMoney(total)}</span>
      <span className="text-right text-sm whitespace-nowrap text-ink-soft tabular-nums">
        <span className="sr-only">{beforeLabel}: </span>
        {wholeMoney(before)}
      </span>
      <span className="text-right whitespace-nowrap">
        {change !== null ? (
          <ChangeTag change={change} goodWhenUp={false} />
        ) : (
          <span className="rounded-xl bg-white/75 px-[9px] py-[3px] text-[13px] font-semibold text-ink-soft">
            nowe
          </span>
        )}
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
  range: { from: string; to: string };
}) {
  const head = (text: string, right = true): ReactNode => (
    <span className={cn(right && "text-right")}>{text}</span>
  );
  return (
    <div className="mt-3">
      <div aria-hidden className={cn(ROW, "pb-1.5 text-[13px] whitespace-nowrap text-ink-soft")}>
        <span />
        <span />
        {head("ostatnie 12 miesięcy", false)}
        {head(totalLabel)}
        {head(beforeLabel)}
        {head("zmiana")}
      </div>
      <ul className="grid grid-cols-1">
        {categories.map(({ category, ids, ...trend }) => (
          <li key={category.id} className="border-t border-ink-line">
            <Link
              href={expensesHref(range, { categoryIds: ids })}
              className={cn(ROW, "rounded-xl py-[9px] transition-colors hover:bg-white/50")}
            >
              <CategoryIcon category={category} />
              <span title={category.name.trim()} className="truncate font-medium">
                {category.name.trim()}
              </span>
              <Numbers trend={trend} month={month} beforeLabel={beforeLabel} />
            </Link>
          </li>
        ))}
        <li className={cn(ROW, "border-t border-ink-line py-[9px] font-semibold")}>
          <span />
          <span>Razem</span>
          <Numbers trend={all} month={month} beforeLabel={beforeLabel} />
        </li>
      </ul>
    </div>
  );
}
