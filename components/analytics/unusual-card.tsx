import { Card, CardHint } from "@/components/analytics/card";
import { EntryButton } from "@/components/analytics/entry-button";
import { CategoryIcon } from "@/components/glass/category-icon";
import { SPAN, TOUCH_WRAP } from "@/components/glass/grid";
import { expensesIn, type MonthScope } from "@/lib/analytics";
import { shiftDay, toGrosze } from "@/lib/budget";
import { monthOf } from "@/lib/calendar";
import { wholeMoney } from "@/lib/money";
import { longDate } from "@/lib/piggy-bank";
import { ruleTitle } from "@/lib/recurring-plan";
import { HISTORY_DAYS, unusualExpenses, type UnusualExpense } from "@/lib/unusual";
import { cn } from "@/lib/utils";

/** Tyle mieści się obok kategorii. */
const COUNT = 4;

/** Z czym porównano ten wydatek. */
function reason({ basis, category, typical }: UnusualExpense) {
  switch (basis) {
    case "last":
      return `Poprzednio ${wholeMoney(typical)}`;
    case "same":
      return `Zwykle ok. ${wholeMoney(typical)}`;
    case "category":
      return `${category.name.trim()}: zwykle ok. ${wholeMoney(typical)}`;
    case "any":
      return `Zwykły zakup to ok. ${wholeMoney(typical)}`;
  }
}

function UnusualRow({ expense, today }: { expense: UnusualExpense; today: string }) {
  const { entry, category } = expense;
  const name = ruleTitle(entry.description, category);
  return (
    <li className="border-t border-ink-line first:border-t-0">
      <EntryButton
        entry={entry}
        className="-mx-2 flex w-[calc(100%+16px)] items-start gap-3 rounded-xl px-2 py-[11px] transition-colors hover:bg-white/50"
      >
        <CategoryIcon category={category} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2.5">
            <span
              title={name}
              className={cn("truncate font-medium", TOUCH_WRAP)}
            >
              {name}
            </span>
            <span className="font-semibold whitespace-nowrap tabular-nums">
              {wholeMoney(toGrosze(entry.amount))}
            </span>
          </span>
          <span className="block text-[13px] text-ink-soft">{longDate(entry.date, today)}</span>
          <span className="mt-1 block text-[13px] text-ink-soft">{reason(expense)}</span>
        </span>
      </EntryButton>
    </li>
  );
}

/** Zdanie zamiast listy, gdy nic nie odstaje. */
function hint({ month, today, compare }: MonthScope) {
  if (compare) return "W tym miesiącu nic nie odstaje od zwykłych kwot.";
  return month === monthOf(today)
    ? "Aplikacja uczy się jeszcze, ile zwykle kosztują Twoje zakupy. Gdy coś będzie dużo droższe, zobaczysz to tutaj."
    : "Z tym miesiącem nie ma jeszcze czego porównać.";
}

/** Wydatki dużo większe niż zwykle; kliknięcie otwiera wpis. */
export function UnusualCard({ index, scope }: { index: number; scope: MonthScope }) {
  const { today, range, categoryById, entries } = scope;
  const known = expensesIn(entries, categoryById, shiftDay(range.from, -HISTORY_DAYS), range.until);
  const found = unusualExpenses(known, categoryById, range, COUNT);
  return (
    <Card index={index} span={SPAN.side} title="Nietypowe wydatki" note="Dużo większe niż zwykle">
      {found.length > 0 ? (
        <ul className="mt-2 grid grid-cols-1">
          {found.map((expense) => (
            <UnusualRow key={expense.entry.id} expense={expense} today={today} />
          ))}
        </ul>
      ) : (
        <CardHint>{hint(scope)}</CardHint>
      )}
    </Card>
  );
}
