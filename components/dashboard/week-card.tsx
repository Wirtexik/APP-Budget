import type { CSSProperties } from "react";

import { PaymentRow } from "@/components/dashboard/payment-row";
import { DayHeading } from "@/components/glass/day-heading";
import { SPAN } from "@/components/glass/grid";
import { Glow } from "@/components/glass/glow";
import { RetryButton } from "@/components/glass/retry-button";
import { Tip } from "@/components/glass/tip";
import { DAY_MONTH, parseDateKey } from "@/lib/budget";
import { paymentsThisMonth, untilLabel, weekOf, type Payment } from "@/lib/dashboard";
import { shortSignedMoney } from "@/lib/money";
import type { PaymentsResult } from "@/lib/server/dashboard";
import { cn } from "@/lib/utils";

const LETTERS = ["P", "W", "Ś", "C", "P", "S", "N"];
/** Tyle najbliższych płatności mieści się obok karty głównej. */
const ROWS = 3;

const describe = ({ title, amount }: Payment) => `${title}, ${shortSignedMoney(amount)}`;

function Day({ date, today, payments }: { date: string; today: string; payments: Payment[] }) {
  const day = parseDateKey(date);
  const position = (day.getDay() + 6) % 7;
  const planned = payments.map(describe);
  const isToday = date === today;

  return (
    <li
      // Fokus tylko tam, gdzie dymek mówi coś, czego nie widać.
      tabIndex={planned.length > 0 ? 0 : undefined}
      aria-current={isToday ? "date" : undefined}
      className={cn(
        "group/tip relative min-h-[52px] rounded-[14px] pt-1.5 pb-2.5 leading-snug font-semibold",
        isToday && "bg-ink text-white"
      )}
    >
      <span
        aria-hidden
        className={cn("block text-[13px] font-normal", isToday ? "text-white/80" : "text-ink-soft")}
      >
        {LETTERS[position]}
      </span>
      <span aria-hidden>{day.getDate()}</span>
      {planned.length > 0 && (
        <span
          aria-hidden
          className="absolute bottom-1 left-1/2 -ml-[2.5px] size-[5px] rounded-full bg-current"
        />
      )}
      <span className="sr-only">
        {DAY_MONTH.format(day)}
        {planned.length > 0 && `: ${planned.join("; ")}`}
      </span>
      {date >= today && (
        <Tip onTap align={position < 2 ? "start" : position > 4 ? "end" : "center"}>
          {planned.join("\n") || "Brak płatności"}
        </Tip>
      )}
    </li>
  );
}

/** Bieżący tydzień i najbliższe płatności: zlecenia stałe oraz wpisy z przyszłą datą. */
export function WeekCard({ today, result }: { today: string; result: PaymentsResult }) {
  const { error, payments } = result;
  const shown = payments.slice(0, ROWS);
  const more =
    paymentsThisMonth(payments, today).length - paymentsThisMonth(shown, today).length;

  return (
    <section
      className={cn(SPAN.side, "rise glow-card glass-card flex flex-col gap-3.5 rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": 2 } as CSSProperties}
    >
      <Glow />
      <DayHeading date={today} />

      <ol
        aria-label="Ten tydzień"
        className="grid grid-cols-7 rounded-[18px] bg-white/45 p-[5px] text-center"
      >
        {weekOf(today).map((date) => (
          <Day
            key={date}
            date={date}
            today={today}
            payments={payments.filter((payment) => payment.date === date)}
          />
        ))}
      </ol>

      {error ? (
        <div role="alert" className="grid flex-1 content-center justify-items-center gap-3 text-center">
          <p className="text-[15px]">Nie udało się wczytać płatności.</p>
          <RetryButton />
        </div>
      ) : shown.length > 0 ? (
        <div>
          <h3 className="sr-only">Najbliższe płatności</h3>
          <ul className="grid grid-cols-1 gap-2">
            {shown.map((payment) => {
              const [, month, date] = payment.date.split("-");
              return (
                <PaymentRow key={payment.key} payment={payment}>
                  {date}.{month} ·{" "}
                  <span className="whitespace-nowrap">{untilLabel(payment.date, today)}</span>
                </PaymentRow>
              );
            })}
          </ul>
          {more > 0 && (
            <p className="mt-2.5 px-[13px] text-[13px] text-ink-soft">
              i jeszcze {more} do końca miesiąca
            </p>
          )}
        </div>
      ) : (
        <p className="grid flex-1 place-content-center text-center text-[15px] text-balance text-ink-soft">
          Przez najbliższe 30 dni nie masz zaplanowanych płatności.
        </p>
      )}
    </section>
  );
}
