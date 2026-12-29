import { ClosingCard } from "@/components/analytics/closing-card";
import { ForecastCard } from "@/components/analytics/forecast-card";
import { SPAN } from "@/components/glass/grid";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { expensesIn, type MonthScope } from "@/lib/analytics";
import { shiftDay } from "@/lib/budget";
import { calendarDays, monthGrid, monthOf } from "@/lib/calendar";
import { dailySpending, limitsOverrun, monthForecast } from "@/lib/forecast";
import { limitStatuses } from "@/lib/limits";
import type { MonthMoneyResult } from "@/lib/server/analytics";
import { cn } from "@/lib/utils";

/** Pieniądze na kontach: prognoza, a w zamkniętym miesiącu stan na jego koniec. */
export function MoneyCard({
  index,
  scope: { month, today, range, categoryById, entries, recorded },
  money: { error, source, payments },
  paidIn,
}: {
  index: number;
  scope: MonthScope;
  money: MonthMoneyResult;
  /** Wpłaty na cele w tym miesiącu: wypełniają plan odkładania. */
  paidIn: number;
}) {
  if (error || !source) {
    return (
      <div className={cn(SPAN.side, "grid [&>section]:content-center")}>
        <Notice alert title="Nie udało się wczytać sald" action={<RetryButton />}>
          {error}
        </Notice>
      </div>
    );
  }

  const dates = monthGrid(month).filter((date) => monthOf(date) === month);
  const days = calendarDays(dates, [], source);
  // Ostatniego dnia nie ma już czego prognozować.
  if (range.until === range.to) {
    const [before] = calendarDays([shiftDay(range.from, -1)], [], source);
    return (
      <ClosingCard
        index={index}
        points={days.map(({ date, balance }) => ({ date, amount: balance }))}
        before={before.balance}
        today={today}
      />
    );
  }

  const expenses = expensesIn(entries, categoryById, recorded?.since ?? range.from, today);
  const forecast = monthForecast(days, source.changes, dailySpending(expenses, recorded), today);
  const limits = limitStatuses([...categoryById.values()], entries, payments, paidIn, today);
  return (
    <ForecastCard
      index={index}
      forecast={forecast}
      overrun={limitsOverrun(limits, expenses, categoryById, recorded, forecast.daysLeft)}
      today={today}
    />
  );
}
