import type { CSSProperties } from "react";
import Link from "next/link";

import { CategoryIcon } from "@/components/analytics/category-icon";
import type { CategoryTotal } from "@/lib/dashboard";
import { expensesHref } from "@/lib/history-query";
import { wholeMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const ROW =
  "grid grid-cols-[38px_minmax(0,1fr)_minmax(0,3.2fr)_96px_46px] items-center gap-3.5 px-2";

/** Kategorie z paskami udziału: miesiąc bez historii i cały rok. */
export function CategoryShares({
  categories,
  range,
  withTotal = false,
}: {
  /** Od największej. */
  categories: CategoryTotal[];
  /** Dni, z których wpisy otwiera kliknięcie. */
  range: { from: string; to: string };
  withTotal?: boolean;
}) {
  const sum = categories.reduce((all, { total }) => all + total, 0);
  return (
    <ul className="mt-3 grid grid-cols-1">
      {categories.map(({ category, ids, total }, i) => (
        <li key={category.id} className="border-t border-ink-line first:border-t-0">
          <Link
            href={expensesHref(range, { categoryIds: ids })}
            className={cn(ROW, "rounded-xl py-3 transition-colors hover:bg-white/50")}
          >
            <CategoryIcon category={category} />
            <span title={category.name.trim()} className="truncate font-medium">
              {category.name.trim()}
            </span>
            <span aria-hidden className="block h-2.5 overflow-hidden rounded-[6px] bg-ink/10">
              <span
                className="fill block h-full rounded-[6px] bg-ink"
                style={
                  { width: `${(total / categories[0].total) * 100}%`, "--i": i } as CSSProperties
                }
              />
            </span>
            <span className="text-right whitespace-nowrap tabular-nums">{wholeMoney(total)}</span>
            <span className="text-right text-sm whitespace-nowrap text-ink-soft tabular-nums">
              {Math.round((total / sum) * 100)}%
            </span>
          </Link>
        </li>
      ))}
      {withTotal && (
        <li className={cn(ROW, "border-t border-ink-line py-3 font-semibold")}>
          <span />
          <span>Razem</span>
          <span />
          <span className="text-right whitespace-nowrap tabular-nums">{wholeMoney(sum)}</span>
          <span />
        </li>
      )}
    </ul>
  );
}
