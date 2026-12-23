import { AmountList, BIG_AMOUNT } from "@/components/analytics/amount-list";
import { BalanceLine } from "@/components/analytics/balance-line";
import { Card, CardHint } from "@/components/analytics/card";
import { SPAN } from "@/components/glass/grid";
import { RollingNumber } from "@/components/glass/rolling-number";
import { DAY_MONTH, parseDateKey } from "@/lib/budget";
import { monthGenitive } from "@/lib/dashboard";
import type { BalancePoint } from "@/lib/forecast";
import { signedZloty, wholeMoney, wholeZloty } from "@/lib/money";

/** Miesiąc, który się skończył: ile zostało na kontach i jak się to zmieniało. */
export function ClosingCard({
  index,
  points,
  before,
  today,
}: {
  index: number;
  points: BalancePoint[];
  /** Suma na koniec poprzedniego miesiąca; null, gdy aplikacja jej nie zna. */
  before: number | null;
  today: string;
}) {
  const { date, amount: end } = points[points.length - 1];
  const known = points.find(({ amount }) => amount !== null);
  const title = `Na koniec ${monthGenitive(date)}`;
  if (end === null || !known) {
    return (
      <Card index={index} span={SPAN.side} title={title}>
        <CardHint>Aplikacja nie zna sald z tego miesiąca, bo jest sprzed pierwszego wpisu.</CardHint>
      </Card>
    );
  }
  const start = before ?? known.amount ?? 0;
  return (
    <Card
      index={index}
      span={SPAN.side}
      title={title}
      note={date === today ? "Tyle jest dziś na kontach" : "Tyle było na kontach"}
    >
      <p className={BIG_AMOUNT}>
        <RollingNumber value={wholeZloty(end)} /> zł
      </p>
      <BalanceLine points={points} today={date} />
      <AmountList
        rows={[
          {
            label:
              before === null
                ? DAY_MONTH.format(parseDateKey(known.date))
                : "na początku miesiąca",
            value: wholeMoney(start),
          },
          { label: "zmiana", value: `${signedZloty(end - start)} zł` },
        ]}
      />
    </Card>
  );
}
