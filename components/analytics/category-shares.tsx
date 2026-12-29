import type { CSSProperties } from "react";
import Link from "next/link";

import {
  ROW_AMOUNT,
  ROW_ICON,
  ROW_NAME,
  SECOND_LINE,
  TWO_LINES,
} from "@/components/analytics/two-line-row";
import { CategoryIcon } from "@/components/glass/category-icon";
import type { CategoryTotal } from "@/lib/dashboard";
import { expensesHref } from "@/lib/history-query";
import { wholeMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const ROW = cn(
  "grid grid-cols-[38px_minmax(0,1fr)_minmax(0,3.2fr)_96px_46px] items-center gap-3.5 px-2",
  TWO_LINES
);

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
            <CategoryIcon category={category} className={ROW_ICON} />
            <span
              title={category.name.trim()}
              className={cn(ROW_NAME, "font-medium")}
            >
              {category.name.trim()}
            </span>
            <span
              aria-hidden
              className={cn(
                SECOND_LINE,
                "block h-2.5 overflow-hidden rounded-[6px] bg-ink/10 @max-[600px]:flex-1"
              )}
            >
              <span
                className="fill block h-full rounded-[6px] bg-ink"
                style={
                  { width: `${(total / categories[0].total) * 100}%`, "--i": i } as CSSProperties
                }
              />
            </span>
            <span className={ROW_AMOUNT}>{wholeMoney(total)}</span>
            <span
              className={cn(
                SECOND_LINE,
                "text-right text-sm whitespace-nowrap text-ink-soft tabular-nums @max-[600px]:w-10"
              )}
            >
              {Math.round((total / sum) * 100)}%
            </span>
          </Link>
        </li>
      ))}
      {withTotal && (
        <li className={cn(ROW, "border-t border-ink-line py-3 font-semibold")}>
          <span className="@max-[600px]:hidden" />
          <span className={ROW_NAME}>Razem</span>
          <span className="@max-[600px]:hidden" />
          <span className={ROW_AMOUNT}>{wholeMoney(sum)}</span>
          <span className="@max-[600px]:hidden" />
        </li>
      )}
    </ul>
  );
}
