import { Card, CardHint } from "@/components/analytics/card";
import { WeeksChart } from "@/components/analytics/weeks-chart";
import { SPAN } from "@/components/glass/grid";
import { largestOf, weekBars, type MonthScope, type WeekBar } from "@/lib/analytics";
import { categoryOf, toGrosze } from "@/lib/budget";
import { ruleTitle } from "@/lib/recurring-plan";
import { weeksSentence } from "@/lib/report-message";

/** Zdanie o najdroższych dniach i o tym, co je tak podniosło; null bez wydatków. */
function note({ expenses, categoryById, waitsFor }: MonthScope, bars: WeekBar[]) {
  const top = bars.reduce((best, bar) => (bar.total > best.total ? bar : best));
  const [largest] = largestOf(
    expenses.filter(({ date }) => {
      const day = Number(date.slice(8, 10));
      return day >= top.first && day <= top.last;
    }),
    1
  );
  if (!largest) return null;
  const title = ruleTitle(largest.description, categoryOf(largest, categoryById));
  return weeksSentence(top, { title, amount: toGrosze(largest.amount) }, waitsFor);
}

/** Kiedy w miesiącu znikają pieniądze. */
export function WeeksCard({ index, scope }: { index: number; scope: MonthScope }) {
  const { month, today, entries, categoryById, compare } = scope;
  const bars = weekBars(entries, categoryById, month, today);
  const empty = bars.every(({ total, before }) => total === 0 && (!compare || before === 0));
  return (
    <Card
      index={index}
      span={SPAN.wide}
      title="Wydatki tydzień po tygodniu"
      note={note(scope, bars)}
    >
      {empty ? (
        <CardHint>Słupki pojawią się po pierwszym wydatku.</CardHint>
      ) : (
        <WeeksChart bars={bars} month={month} compare={compare} />
      )}
    </Card>
  );
}
