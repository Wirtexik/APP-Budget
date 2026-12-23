import { Card } from "@/components/analytics/card";
import { DayGrid } from "@/components/analytics/day-grid";
import { SPAN } from "@/components/glass/grid";
import type { ReportRow } from "@/lib/analytics";
import type { Category, Id } from "@/lib/budget";
import { MIN_HABIT_DAYS, busiestWeekdays, dayMap, dayTotals } from "@/lib/day-map";

const SCALE = ["bg-map-1", "bg-map-2", "bg-map-3", "bg-map-4", "bg-map-5"];

function note(year: string, totals: (number | null)[], today: string) {
  const busiest = busiestWeekdays(dayMap(year, totals));
  if (busiest) return `Najwięcej wydajesz ${busiest}.`;
  const known = totals.filter((total) => total !== null).length;
  return year === today.slice(0, 4) && known < MIN_HABIT_DAYS
    ? "Z każdym dniem przybywa tu jeden kwadrat, a im ciemniejszy, tym więcej wydane."
    : "Im ciemniejszy kwadrat, tym więcej wydane tego dnia.";
}

/** Cały rok w kwadratach; kliknięcie otwiera wydatki z tego dnia. */
export function DayMapCard({
  index,
  year,
  rows,
  categoryById,
  today,
}: {
  index: number;
  year: string;
  rows: ReportRow[];
  categoryById: Map<Id, Category>;
  today: string;
}) {
  const totals = dayTotals(rows, categoryById, year, today);
  return (
    <Card
      index={index}
      span={SPAN.full}
      title={`Mapa dni ${year}`}
      note={`${note(year, totals, today)} Bez stałych płatności.`}
      aside={
        <span aria-hidden className="flex items-center gap-1 text-[13px] text-ink-soft">
          mniej
          {SCALE.map((color) => (
            <span key={color} className={`size-3.5 rounded-[4px] ${color}`} />
          ))}
          więcej
        </span>
      }
    >
      <DayGrid year={year} totals={totals} />
    </Card>
  );
}
