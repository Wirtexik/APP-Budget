import type { CSSProperties } from "react";

import { PaymentRow } from "@/components/dashboard/payment-row";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { plural } from "@/lib/budget";
import type { Payment } from "@/lib/dashboard";
import { wholeZloty } from "@/lib/money";
import { spendingOf, termLabel } from "@/lib/recurring-plan";
import { cn } from "@/lib/utils";

/** Tyle wierszy mieści się obok karty z kosztem rocznym. */
const ROWS = 4;

/** Terminy stałych płatności i wpływów z najbliższych 30 dni. */
export function SoonCard({
  index,
  payments,
  today,
}: {
  index: number;
  payments: Payment[];
  today: string;
}) {
  const spending = spendingOf(payments);
  const more = payments.length - ROWS;
  return (
    <section
      className={cn(SPAN.side, "rise glow-card glass-card flex flex-col rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <header className="mb-3.5 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">Najbliższe 30 dni</h2>
        {spending > 0 && (
          <p className="text-sm whitespace-nowrap text-ink-soft tabular-nums">
            <span className="sr-only">płatności razem: </span>
            {wholeZloty(spending)} zł
          </p>
        )}
      </header>
      {payments.length > 0 ? (
        <>
          <ul className="grid grid-cols-1 gap-2">
            {payments.slice(0, ROWS).map((payment) => (
              <PaymentRow key={payment.key} payment={payment}>
                {termLabel(payment.date, today)}
              </PaymentRow>
            ))}
          </ul>
          {more > 0 && (
            <p className="mt-2.5 px-[13px] text-[13px] text-ink-soft">
              i jeszcze {more} {plural(more, "pozycja", "pozycje", "pozycji")}
            </p>
          )}
        </>
      ) : (
        <p className="grid flex-1 place-content-center py-8 text-center text-[15px] text-balance text-ink-soft">
          Przez najbliższe 30 dni nic nie przypada.
        </p>
      )}
    </section>
  );
}
