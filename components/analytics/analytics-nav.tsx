"use client";

// Oglądany miesiąc albo rok. Jest w adresie, a liczy go serwer. Kontrolki stoją w nagłówku,
// a karty w treści widoku, więc obie części biorą stąd to samo: wybór pokazany od razu i to,
// czy nowe dane jeszcze się wczytują.

import {
  createContext,
  useContext,
  useOptimistic,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { spanFromParams, spanHref, type Span } from "@/lib/analytics";
import { warsawToday } from "@/lib/today";

interface AnalyticsNavState {
  span: Span;
  today: string;
  pending: boolean;
  show: (span: Span) => void;
}

const NavContext = createContext<AnalyticsNavState | null>(null);

export function useAnalyticsNav(): AnalyticsNavState {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useAnalyticsNav działa tylko wewnątrz <AnalyticsNav>.");
  return nav;
}

export function AnalyticsNav({ children }: { children: ReactNode }) {
  // Nie z układu: Next trzyma go w pamięci przeglądarki, więc po północy miałby wczorajszy dzień.
  const today = warsawToday();
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [span, setSpan] = useOptimistic(spanFromParams(params, today));

  function show(next: Span) {
    startTransition(() => {
      setSpan(next);
      router.replace(spanHref(next, today), { scroll: false });
    });
  }

  return <NavContext.Provider value={{ span, today, pending, show }}>{children}</NavContext.Provider>;
}
