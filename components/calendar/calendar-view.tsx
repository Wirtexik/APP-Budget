"use client";

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";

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

  // W telefonie dzień jest pod miesiącem, zwykle poza ekranem. Dotknięcie podsuwa widok tak,
  // żeby było widać początek dnia, ale nie dalej, niż zostaje na ekranie dotknięta kratka.
  const start = useRef<HTMLSpanElement>(null);
  function pick(date: string) {
    setPicked(date);
    const scroller = start.current?.closest(".scroll-thin");
    const cell = document.querySelector(`[role="grid"] [data-day="${date}"]`);
    if (!start.current || !scroller || !cell || !matchMedia("(pointer: coarse)").matches) return;
    const view = scroller.getBoundingClientRect();
    const hidden = start.current.getBoundingClientRect().bottom - view.bottom;
    const room = cell.getBoundingClientRect().top - view.top - 8;
    if (hidden <= 0 || room <= 0) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({ top: Math.min(hidden, room), behavior: calm ? "auto" : "smooth" });
  }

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
          className="rise glow-card glass-card rounded-[26px] p-3.5 @max-[600px]:rounded-[22px] @max-[600px]:p-2.5"
          style={{ "--i": 1 } as CSSProperties}
        >
          <Glow />
          <MonthGrid
            days={days}
            context={{ month, today, categoryById, accounts, account }}
            picked={day.date}
            over={dragged?.over ?? null}
            lifted={dragged?.row.key ?? null}
            onPick={pick}
          />
          <CalendarLegend inviting={!hasRules && month >= monthOf(today)} />
        </section>
        <aside aria-label="Wybrany dzień" className={DAY_COLUMN}>
          <section
            className="rise glow-card glass-card rounded-[26px] p-4 @max-[600px]:rounded-[22px] @min-[1120px]:p-5"
            style={{ "--i": 2 } as CSSProperties}
          >
            <Glow />
            <span ref={start} aria-hidden className="pointer-events-none absolute top-0 h-[190px]" />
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
