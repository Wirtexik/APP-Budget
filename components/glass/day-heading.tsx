import { MONTH_NAMES, WEEKDAY, parseDateKey } from "@/lib/budget";

/** Duży numer dnia, a obok dzień tygodnia i miesiąc. */
export function DayHeading({ date }: { date: string }) {
  const day = parseDateKey(date);
  return (
    <div className="flex items-center gap-3.5">
      <b aria-hidden className="text-[50px] leading-[0.9] font-medium tracking-[-0.05em]">
        {day.getDate()}
      </b>
      <div>
        <h2 className="text-lg leading-snug font-semibold tracking-[-0.01em] first-letter:uppercase">
          {WEEKDAY.format(day)}
          <span className="sr-only">, {day.getDate()}</span>
        </h2>
        <p className="text-sm text-ink-soft">
          {MONTH_NAMES[day.getMonth()].toLowerCase()} {day.getFullYear()}
        </p>
      </div>
    </div>
  );
}
