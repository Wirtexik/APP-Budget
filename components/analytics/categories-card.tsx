import { Card, CardHint } from "@/components/analytics/card";
import { CategoryShares } from "@/components/analytics/category-shares";
import { CategoryTrends } from "@/components/analytics/category-trends";
import { SPAN } from "@/components/glass/grid";
import type { CategoryTrend, MonthScope, Trend } from "@/lib/analytics";
import { formatDate } from "@/lib/budget";
import { comparisonDay, monthName } from "@/lib/dashboard";

export const CATEGORIES_NOTE = "Kliknięcie otwiera wpisy z tej kategorii";

/** Na co poszły pieniądze: udział kategorii, a od drugiego miesiąca trend i porównanie. */
export function CategoriesCard({
  index,
  scope: { month, range, compare },
  trends: { rows, all },
}: {
  index: number;
  scope: MonthScope;
  trends: { rows: CategoryTrend[]; all: Trend };
}) {
  const closed = range.until === range.to;
  const compared = comparisonDay(range.until);
  const before = closed ? monthName(compared).toLowerCase() : `do ${formatDate(compared).slice(0, 5)}`;
  return (
    <Card index={index} span={SPAN.wide} title="Kategorie" note={rows.length > 0 && CATEGORIES_NOTE}>
      {rows.length === 0 ? (
        <CardHint>Kategorie pojawią się po pierwszym wydatku.</CardHint>
      ) : compare ? (
        <CategoryTrends
          categories={rows}
          all={all}
          month={month}
          totalLabel={closed ? monthName(month).toLowerCase() : "do dziś"}
          beforeLabel={before}
          beforeShort={closed ? before.slice(0, 3) : before}
          range={range}
        />
      ) : (
        <CategoryShares
          categories={rows.filter(({ total }) => total > 0)}
          range={range}
          withTotal
        />
      )}
    </Card>
  );
}
