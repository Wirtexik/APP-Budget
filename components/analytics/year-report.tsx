import { Card, CardHint } from "@/components/analytics/card";
import { CATEGORIES_NOTE } from "@/components/analytics/categories-card";
import { CategoryShares } from "@/components/analytics/category-shares";
import { DayMapCard } from "@/components/analytics/day-map-card";
import { FrequentCard } from "@/components/analytics/frequent-card";
import { ReportCard } from "@/components/analytics/report-card";
import { YearChart } from "@/components/analytics/year-chart";
import { AddEntryButton } from "@/components/entry/add-entry-button";
import { SPAN } from "@/components/glass/grid";
import {
  expensesIn,
  firstFullMonth,
  firstRecorded,
  fullMonths,
  largestOf,
  spanDays,
  withoutRules,
  yearMonths,
} from "@/lib/analytics";
import { shiftMonth } from "@/lib/calendar";
import { expensesByCategory, flowUntil } from "@/lib/dashboard";
import { monthSavings } from "@/lib/goals";
import { AVERAGE_MONTHS, reportFigures, yearReport } from "@/lib/report-message";
import type { ReportResult } from "@/lib/server/analytics";

/** Karty roku. */
export function YearReport({
  year,
  today,
  report: { categories, entries, changes },
}: {
  /** `RRRR`. */
  year: string;
  today: string;
  report: ReportResult;
}) {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const range = spanDays(year, today);
  const { from, until } = range;
  const current = until < range.to;
  const totals = {
    ...flowUntil(entries, categoryById, until, from),
    saved: monthSavings(changes, until, from).net,
  };
  const empty = totals.income === 0 && totals.expenses === 0 && totals.saved === 0;
  const months = yearMonths(entries, categoryById, year, today);
  const first = firstRecorded(entries);
  const expenses = expensesIn(entries, categoryById, from, until);
  const shares = expensesByCategory(entries, categoryById, until, from);

  return (
    <>
      <ReportCard
        message={yearReport({
          ...totals,
          year,
          today,
          categories: shares,
          months,
          full: fullMonths(months, first, today),
          averageFrom: first && shiftMonth(firstFullMonth(first), AVERAGE_MONTHS),
        })}
        figures={empty ? [] : reportFigures(totals)}
        // Z czynszem byłoby tu trzy razy to samo.
        largest={largestOf(withoutRules(expenses), 3)}
        largestLabel="Największe, bez stałych płatności"
        categoryById={categoryById}
        today={today}
      >
        {empty && current && <AddEntryButton tone="white" />}
      </ReportCard>
      {(current || !empty) && (
        <>
          <FrequentCard
            index={2}
            note={current ? "Od stycznia do dziś" : "W całym roku"}
            hint={
              current
                ? "Gdy kupisz coś trzy razy, zobaczysz tutaj, ile to razem kosztuje."
                : "W tym roku nic nie powtórzyło się trzy razy."
            }
            expenses={expenses}
            categoryById={categoryById}
            range={range}
            count={4}
            whole
          />
          <Card
            index={3}
            span={SPAN.full}
            title={`Przychody i wydatki ${year}`}
            note={
              !empty && "Pod miesiącem jest kwota, która została. Kliknięcie otwiera raport miesiąca."
            }
          >
            {empty ? (
              <CardHint>Słupki pojawią się po pierwszych wpisach.</CardHint>
            ) : (
              <YearChart months={months} today={today} />
            )}
          </Card>
          <Card
            index={4}
            span={SPAN.full}
            title="Kategorie"
            note={shares.length > 0 && CATEGORIES_NOTE}
          >
            {shares.length === 0 ? (
              <CardHint>Kategorie pojawią się po pierwszym wydatku.</CardHint>
            ) : (
              <CategoryShares categories={shares} range={range} />
            )}
          </Card>
          <DayMapCard
            index={5}
            year={year}
            rows={entries}
            categoryById={categoryById}
            today={today}
          />
        </>
      )}
    </>
  );
}
