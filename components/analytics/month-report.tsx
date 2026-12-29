import { CategoriesCard } from "@/components/analytics/categories-card";
import { DayMapCard } from "@/components/analytics/day-map-card";
import { FrequentCard } from "@/components/analytics/frequent-card";
import { MoneyCard } from "@/components/analytics/money-card";
import { ReportCard } from "@/components/analytics/report-card";
import { UnusualCard } from "@/components/analytics/unusual-card";
import { WeeksCard } from "@/components/analytics/weeks-card";
import { AddEntryButton } from "@/components/entry/add-entry-button";
import { categoryTrends, largestOf, monthScope } from "@/lib/analytics";
import { monthOf } from "@/lib/calendar";
import { flowUntil } from "@/lib/dashboard";
import { monthSavings } from "@/lib/goals";
import { monthReport, reportFigures } from "@/lib/report-message";
import type { MonthMoneyResult, ReportResult } from "@/lib/server/analytics";

/** Karty miesiąca. */
export function MonthReport({
  month,
  today,
  report: { categories, entries, changes },
  money,
}: {
  /** `RRRR-MM`. */
  month: string;
  today: string;
  report: ReportResult;
  money: MonthMoneyResult;
}) {
  const scope = monthScope(month, today, entries, categories);
  const { range, categoryById, expenses, compare, waitsFor } = scope;
  const current = month === monthOf(today);
  const trends = categoryTrends(entries, categoryById, range.until);
  const savings = monthSavings(changes, range.until);
  const totals = { ...flowUntil(entries, categoryById, range.until), saved: savings.net };
  const empty = totals.income === 0 && totals.expenses === 0 && totals.saved === 0;

  return (
    <>
      <ReportCard
        message={monthReport({
          ...totals,
          month,
          today,
          categories: trends.rows,
          before: compare ? trends.all.before : null,
          waitsFor,
        })}
        figures={empty ? [] : reportFigures(totals)}
        largest={largestOf(expenses, 3)}
        categoryById={categoryById}
        today={today}
      >
        {empty && current && <AddEntryButton tone="white" />}
      </ReportCard>
      <MoneyCard index={2} scope={scope} money={money} paidIn={savings.paidIn} />
      {/* Miniony miesiąc bez wydatków już się nie zmieni, więc nie ma czego zapowiadać. */}
      {(current || expenses.length > 0) && (
        <>
          <CategoriesCard index={3} scope={scope} trends={trends} />
          <UnusualCard index={4} scope={scope} />
          <WeeksCard index={5} scope={scope} />
          <FrequentCard
            index={6}
            note="Co najmniej 3 razy w tym miesiącu"
            hint={
              current
                ? "Gdy kupisz coś trzy razy, zobaczysz tutaj, ile to razem kosztuje."
                : "W tym miesiącu nic nie powtórzyło się trzy razy."
            }
            expenses={expenses}
            categoryById={categoryById}
            range={range}
            count={5}
          />
        </>
      )}
      <DayMapCard
        index={7}
        year={month.slice(0, 4)}
        rows={entries}
        categoryById={categoryById}
        today={today}
      />
    </>
  );
}
