import Link from "next/link";

import { Card, CardHint } from "@/components/analytics/card";
import { CategoryIcon } from "@/components/analytics/category-icon";
import { SPAN } from "@/components/glass/grid";
import { COMPACT_TEXT } from "@/components/transactions/row-style";
import { frequentPurchases, type FrequentPurchase, type SpanDays } from "@/lib/analytics";
import { pluralEntries, type Category, type Entry, type Id } from "@/lib/budget";
import { expensesHref } from "@/lib/history-query";
import { money, wholeMoney } from "@/lib/money";

function PurchaseRow({
  purchase: { title, description, category, ids, count, total },
  range,
  whole,
}: {
  purchase: FrequentPurchase;
  range: SpanDays;
  whole: boolean;
}) {
  return (
    <li>
      <Link
        href={expensesHref(range, { categoryIds: ids, query: description })}
        className="flex items-center gap-3 rounded-2xl bg-white/50 px-[13px] py-[9px] transition-colors hover:bg-white/72"
      >
        <CategoryIcon category={category} />
        {/* W wąskiej karcie kwota schodzi pod spód, zamiast ucinać nazwę. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <span className={COMPACT_TEXT}>
            <span className="font-medium">{title}</span>
            {/* Twarda spacja: licznik nie może zostać sam w następnej linii. */}
            {"\u00a0"}
            <span className="ml-1 rounded-[9px] bg-ink px-[7px] py-px text-[13px] font-semibold whitespace-nowrap text-white">
              <span aria-hidden>×{count}</span>
              <span className="sr-only">
                {count} {pluralEntries(count)}
              </span>
            </span>
            <span className="block text-[13px] whitespace-nowrap text-ink-soft">
              średnio {money(Math.round(total / count))}
            </span>
          </span>
          <span className="ml-auto font-semibold whitespace-nowrap tabular-nums">
            {whole ? wholeMoney(total) : money(total)}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** To, co kupuje się najczęściej, i ile to razem kosztuje; kliknięcie otwiera te wpisy. */
export function FrequentCard({
  index,
  note,
  hint,
  expenses,
  categoryById,
  range,
  count,
  whole = false,
}: {
  index: number;
  note: string;
  /** Zdanie zamiast listy, gdy nic się jeszcze nie powtórzyło. */
  hint: string;
  expenses: Entry[];
  categoryById: Map<Id, Category>;
  range: SpanDays;
  /** Ile pozycji mieści się obok sąsiedniej karty. */
  count: number;
  /** Sumy z całego roku są duże, więc bez groszy. */
  whole?: boolean;
}) {
  const purchases = frequentPurchases(expenses, categoryById, count);
  return (
    <Card index={index} span={SPAN.side} title="Często kupowane" note={note}>
      {purchases.length > 0 ? (
        <ul className="mt-3.5 grid grid-cols-1 gap-2">
          {purchases.map((purchase) => (
            <PurchaseRow key={purchase.key} purchase={purchase} range={range} whole={whole} />
          ))}
        </ul>
      ) : (
        <CardHint>{hint}</CardHint>
      )}
    </Card>
  );
}
