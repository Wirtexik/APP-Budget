import Link from "next/link";

import { AmountList, BIG_AMOUNT } from "@/components/analytics/amount-list";
import { BalanceLine } from "@/components/analytics/balance-line";
import { Card } from "@/components/analytics/card";
import { SPAN } from "@/components/glass/grid";
import { RollingNumber } from "@/components/glass/rolling-number";
import { DAY_MONTH, parseDateKey } from "@/lib/budget";
import { roughly, type Forecast } from "@/lib/forecast";
import { wholeMoney, wholeZloty } from "@/lib/money";

/** Ile będzie na kontach ostatniego dnia miesiąca i z czego to wynika. */
export function ForecastCard({
  index,
  forecast: { points, today: now, end, incoming, outgoing, daily, usual },
  overrun,
  today,
}: {
  index: number;
  forecast: Forecast;
  /** O ile wydatki przekroczą limity; 0, gdy się w nich zmieszczą. */
  overrun: number;
  today: string;
}) {
  const over = roughly(overrun);
  return (
    <Card
      index={index}
      span={SPAN.side}
      title={`Prognoza na ${DAY_MONTH.format(parseDateKey(points[points.length - 1].date))}`}
      note="Tyle będzie na kontach"
    >
      <p className={BIG_AMOUNT}>
        ok. <RollingNumber value={wholeZloty(roughly(end))} /> zł
      </p>
      <BalanceLine points={points} today={today} />
      <AmountList
        rows={[
          { label: "dziś na kontach", value: wholeMoney(now) },
          ...(incoming > 0 ? [{ label: "zaplanowane wpływy", value: `+${wholeMoney(incoming)}` }] : []),
          ...(outgoing > 0 ? [{ label: "zaplanowane płatności", value: `−${wholeMoney(outgoing)}` }] : []),
          ...(daily && usual > 0
            ? [
                {
                  label: `zwykłe wydatki, ok. ${wholeZloty(daily.perDay)} zł dziennie`,
                  value: `−${wholeMoney(usual)}`,
                },
              ]
            : []),
        ]}
      />
      {over > 0 && (
        <p className="mt-2.5 rounded-xl bg-[#ffd9d3] px-3 py-2 text-sm font-medium text-danger">
          Wydatki przekroczą limity o ok. {wholeMoney(over)}.
        </p>
      )}
      {/* Zero na kontach znaczy, że nikt nie podał jeszcze ich sald. */}
      {now === 0 ? (
        <p className="mt-2.5 text-[13px] text-ink-soft">
          <Link href="/konta" className="hit-44 font-medium text-ink underline underline-offset-2">
            Podaj, ile masz na kontach
          </Link>
          , a prognoza zacznie od prawdziwej kwoty.
        </p>
      ) : (
        (!daily || daily.early) && (
          <p className="mt-2.5 text-[13px] text-ink-soft">
            {daily
              ? "Zwykłe wydatki liczone na razie z pierwszych tygodni."
              : "Zwykłe wydatki dojdą do prognozy, gdy uzbiera się tydzień wpisów."}
          </p>
        )
      )}
    </Card>
  );
}
