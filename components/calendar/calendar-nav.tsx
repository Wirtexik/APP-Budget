"use client";

// Oglądany miesiąc i konto. Są w adresie, a dane liczy serwer. Kontrolki stoją w nagłówku,
// a siatka w treści widoku, więc obie części biorą stąd to samo: wybór pokazany od razu
// i to, czy nowe dane jeszcze się wczytują.

import {
  createContext,
  useContext,
  useOptimistic,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { calendarHref, calendarQuery, type CalendarQuery } from "@/lib/calendar";
import { warsawToday } from "@/lib/today";

interface CalendarNavState extends CalendarQuery {
  today: string;
  pending: boolean;
  show: (patch: Partial<CalendarQuery>) => void;
}

const NavContext = createContext<CalendarNavState | null>(null);

export function useCalendarNav(): CalendarNavState {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useCalendarNav działa tylko wewnątrz <CalendarNav>.");
  return nav;
}

export function CalendarNav({ children }: { children: ReactNode }) {
  // Nie z układu: Next trzyma go w pamięci przeglądarki, więc po północy miałby wczorajszy dzień.
  const today = warsawToday();
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useOptimistic(calendarQuery(params, today));

  function show(patch: Partial<CalendarQuery>) {
    const next = { ...query, ...patch };
    startTransition(() => {
      setQuery(next);
      router.replace(calendarHref(next, today), { scroll: false });
    });
  }

  return (
    <NavContext.Provider value={{ ...query, today, pending, show }}>{children}</NavContext.Provider>
  );
}
