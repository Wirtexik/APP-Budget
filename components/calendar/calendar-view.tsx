"use client";

import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";

import { CALENDAR_GRID, DAY_COLUMN } from "@/components/calendar/calendar-grid";
import { CalendarLegend } from "@/components/calendar/calendar-legend";
import { useCalendarNav } from "@/components/calendar/calendar-nav";
import { DayPanel } from "@/components/calendar/day-panel";
import { DragLabel } from "@/components/calendar/drag-label";
import { MonthGrid, focusDay } from "@/components/calendar/month-grid";
import { useDayMoves } from "@/components/calendar/use-day-moves";
import { useEntryDrag } from "@/components/calendar/use-entry-drag";
import { Glow, GlowArea } from "@/components/glass/glow";
import { canMove, chipOf, firstPicked, monthOf } from "@/lib/calendar";
import type { EntryGroup } from "@/lib/entry-groups";
import type { CalendarResult } from "@/lib/server/calendar";
import { cn } from "@/lib/utils";

export function CalendarView({
  month,
  today,
  calendar,
}: {
  month: string;
  today: string;
  calendar: CalendarResult;
}) {
  const { categories, accounts, account, hasRules, lastEntries } = calendar;
  const { pending } = useCalendarNav();
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const { days, saving, move } = useDayMoves(calendar.days);

  // Nowy miesiąc zaczyna od swojego dnia, ale karty zostają te same i nie wjeżdżają od nowa.
  const [shown, setShown] = useState(month);
  const [picked, setPicked] = useState(() => firstPicked(month, today));
  if (shown !== month) {
    setShown(month);
    setPicked(firstPicked(month, today));
  }
  // Cofnięcie przeniesienia może wskazać dzień miesiąca, którego już nie widać.
  const day =
    days.find(({ date }) => date === picked) ??
    days.find(({ date }) => date === firstPicked(month, today)) ??
    days[0];

  const { dragged, ghost, hold } = useEntryDrag((row: EntryGroup, to: string) => {
    move(row, to, () => setPicked(row.date));
    setPicked(to);
    // Fokus został na dniu albo wierszu, od którego zaczęto, a tego może już nie być.
    focusDay(to, { preventScroll: true });
  });

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (saving || !(e.target instanceof Element)) return;
    const key = e.target.closest<HTMLElement>("[data-move]")?.dataset.move;
    const row = key && days.flatMap(({ rows }) => rows).find((r) => r.key === key);
    if (row && canMove(row, categoryById)) hold(e, row);
  }

  return (
    <div
      onPointerDown={onPointerDown}
      aria-busy={pending}
      className={cn(
        "transition-opacity duration-200",
        pending && "opacity-60",
        dragged && "**:cursor-grabbing!"
      )}
    >
      <GlowArea className={CALENDAR_GRID}>
        <section
          className="rise glow-card glass-card rounded-[26px] p-3.5"
          style={{ "--i": 1 } as CSSProperties}
        >
          <Glow />
          <MonthGrid
            days={days}
            context={{ month, today, categoryById, accounts, account }}
            picked={day.date}
            over={dragged?.over ?? null}
            lifted={dragged?.row.key ?? null}
            onPick={setPicked}
          />
          <CalendarLegend inviting={!hasRules && month >= monthOf(today)} />
        </section>
        <aside aria-label="Wybrany dzień" className={DAY_COLUMN}>
          <section
            className="rise glow-card glass-card rounded-[26px] p-4 @min-[1120px]:p-5"
            style={{ "--i": 2 } as CSSProperties}
          >
            <Glow />
            <DayPanel
              day={day}
              today={today}
              categoryById={categoryById}
              accounts={accounts}
              account={account}
              lastEntries={lastEntries}
            />
          </section>
        </aside>
      </GlowArea>
      {dragged && (
        <DragLabel
          ref={ghost}
          dragged={dragged}
          chip={chipOf(dragged.row, categoryById, accounts)}
        />
      )}
    </div>
  );
}
