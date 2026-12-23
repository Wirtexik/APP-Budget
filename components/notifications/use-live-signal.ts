"use client";

import { useEffect } from "react";

import type { Id } from "@/lib/budget";
import { getSupabase } from "@/lib/supabase";

/** Kilka zmian naraz (np. po usunięciu znajomego) to jeden sygnał. */
const SETTLE_MS = 400;

/**
 * Woła `onSignal`, gdy baza da znać, że zmieniło się coś między mną a znajomym. Sygnał
 * jest pusty: dane pobiera się potem zwykłą drogą. Kanał otwiera migracja
 * 20261223180500_friends_live.sql; bez niej odświeżanie robi powrót do karty.
 */
export function useLiveSignal(userId: Id, onSignal: () => void) {
  useEffect(() => {
    const supabase = getSupabase();
    let closed = false;
    let timer: number | undefined;
    const channel = supabase
      .channel(`user:${userId}`, { config: { private: true } })
      .on("broadcast", { event: "zmiana" }, () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(onSignal, SETTLE_MS);
      });

    // Prywatny kanał sprawdza token sesji już przy dołączaniu.
    void supabase.realtime
      .setAuth()
      .then(() => {
        if (closed) return;
        channel.subscribe((_, error) => {
          // Brak uprawnień sam nie minie, a biblioteka próbowałaby bez końca.
          if (error && /unauthorized/i.test(error.message)) void supabase.removeChannel(channel);
        });
      })
      // Bez tokenu nie ma kanału; zostaje odświeżanie po powrocie do karty.
      .catch(() => undefined);
    return () => {
      closed = true;
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [userId, onSignal]);
}
