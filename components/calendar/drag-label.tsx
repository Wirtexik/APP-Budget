"use client";

import type { RefObject } from "react";
import { createPortal } from "react-dom";

import type { DraggedEntry } from "@/components/calendar/use-entry-drag";
import type { DayChip } from "@/lib/calendar";
import { signedMoney } from "@/lib/money";

/** Etykieta wpisu pod kursorem; przesuwa ją `useEntryDrag`. */
export function DragLabel({
  dragged: { x, y },
  chip: { title, count, amount, incoming },
  ref,
}: {
  dragged: DraggedEntry;
  chip: DayChip;
  ref: RefObject<HTMLDivElement | null>;
}) {
  // Przy samym korzeniu wersji 2.0, bo karty mają własne układy współrzędnych.
  return createPortal(
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed z-50 flex max-w-[220px] -rotate-2 items-center gap-2.5 rounded-xl bg-white px-3 py-[7px] text-sm shadow-[0_14px_30px_-10px_rgb(0_0_0/0.5)]"
      style={{ left: x + 10, top: y + 8 }}
    >
      <span className="min-w-0 truncate">{title}</span>
      {count > 1 && <span>×{count}</span>}
      <span className="whitespace-nowrap tabular-nums">
        {signedMoney(incoming ? amount : -amount)}
      </span>
    </div>,
    document.querySelector('[data-ui="glass"]') ?? document.body
  );
}
