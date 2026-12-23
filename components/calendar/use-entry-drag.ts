"use client";

// Chwytanie wpisu myszą i puszczanie go na innym dniu. Kratki dni mają `data-day`. Bez
// natywnego przeciągania przeglądarki: tu pod kursorem jedzie nasza etykieta, a klawiatura
// i dotyk zmieniają dzień w oknie wpisu.

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

import type { EntryGroup } from "@/lib/entry-groups";

/** Tyle pikseli ruchu odróżnia przeciąganie od kliknięcia. */
const START = 6;
/** Tak blisko krawędzi widok zaczyna się sam przewijać. */
const EDGE = 56;

export interface DraggedEntry {
  row: EntryGroup;
  /** Dzień pod kursorem. */
  over: string | null;
  /** Gdzie zaczęto: stąd rusza etykieta. */
  x: number;
  y: number;
}

/** Najbliższy przodek, który się przewija. */
function scrollerOf(start: Element): Element | null {
  for (let node = start.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

const swallow = (e: Event) => e.stopPropagation();

export function useEntryDrag(onDrop: (row: EntryGroup, date: string) => void): {
  dragged: DraggedEntry | null;
  ghost: RefObject<HTMLDivElement | null>;
  hold: (e: PointerEvent, row: EntryGroup) => void;
} {
  const [dragged, setDragged] = useState<DraggedEntry | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const release = useRef<AbortController | null>(null);
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  });
  useEffect(() => () => release.current?.abort(), []);

  const hold = useCallback((e: PointerEvent, row: EntryGroup) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    const [x, y] = [e.clientX, e.clientY];
    const pointer = { x, y };
    const scroller = scrollerOf(e.currentTarget);
    const controller = new AbortController();
    const { signal } = controller;
    release.current = controller;
    let active = false;
    let cancelled = false;
    let over: string | null = null;

    function follow() {
      if (ghost.current) {
        ghost.current.style.transform = `translate(${pointer.x - x}px, ${pointer.y - y}px)`;
      }
      const hit = document.elementFromPoint(pointer.x, pointer.y);
      const day = hit?.closest<HTMLElement>("[data-day]")?.dataset.day;
      // W wąskiej przerwie między kratkami zostaje ostatni dzień.
      const next = day ?? (hit?.closest('[role="grid"]') ? over : null);
      if (next === over) return;
      over = next;
      setDragged({ row, over, x, y });
    }

    // Siatka bywa wyższa od okna, więc przy krawędzi widok przewija się pod kursorem.
    function scroll() {
      if (signal.aborted || cancelled || !scroller) return;
      const { top, bottom } = scroller.getBoundingClientRect();
      const past = Math.min(pointer.y - top - EDGE, 0) + Math.max(pointer.y - bottom + EDGE, 0);
      if (past !== 0) scroller.scrollTop += past / 5;
      requestAnimationFrame(scroll);
    }

    // Przycisk myszy jest jeszcze wciśnięty, więc resztę robi dopiero jego puszczenie.
    function cancel() {
      cancelled = true;
      over = null;
      setDragged(null);
    }

    function finish() {
      controller.abort();
      if (!active) return;
      setDragged(null);
      // Puszczenie nad wierszem, od którego zaczęto, nie jest jego kliknięciem.
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true));
      if (over !== null && over !== row.date) drop.current(row, over);
    }

    window.addEventListener(
      "pointermove",
      (move) => {
        if (cancelled) return;
        pointer.x = move.clientX;
        pointer.y = move.clientY;
        if (!active) {
          if (Math.hypot(pointer.x - x, pointer.y - y) < START) return;
          active = true;
          setDragged({ row, over, x, y });
          scroll();
        }
        follow();
      },
      { signal }
    );
    window.addEventListener("scroll", () => active && !cancelled && follow(), {
      signal,
      capture: true,
    });
    window.addEventListener("keydown", ({ key }) => key === "Escape" && cancel(), { signal });
    window.addEventListener("blur", cancel, { signal });
    window.addEventListener("pointercancel", cancel, { signal });
    window.addEventListener("pointercancel", finish, { signal });
    window.addEventListener("pointerup", finish, { signal });
  }, []);

  return { dragged, ghost, hold };
}
