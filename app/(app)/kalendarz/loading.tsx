import { CALENDAR_GRID } from "@/components/calendar/calendar-grid";

/** Zarys miesiąca i wybranego dnia w czasie wczytywania. */
export default function CalendarLoading() {
  return (
    <div role="status">
      <span className="sr-only">Wczytywanie…</span>
      <div className={CALENDAR_GRID}>
        <div className="glass-card h-[740px] animate-pulse rounded-[26px] @max-[600px]:h-[470px] @max-[600px]:rounded-[22px]" />
        <div className="glass-card h-[380px] animate-pulse rounded-[26px] @max-[600px]:rounded-[22px]" />
      </div>
    </div>
  );
}
