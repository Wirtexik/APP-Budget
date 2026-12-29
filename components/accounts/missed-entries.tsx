"use client";

import { useCallback, useEffect } from "react";
import { toast } from "sonner";

import { missedEntryAction } from "@/app/(app)/konta/actions";
import { useAskBalance } from "@/components/accounts/balance-question";
import { useStart } from "@/components/start/start-store";

/**
 * Pyta po kolei o wpisy, o które nikt nie zapytał (stara aplikacja, zlecenie stałe), z datą
 * dnia, w którym ustawiono saldo. Bez odpowiedzi wrócą następnym razem.
 */
export function useAskMissed() {
  const ask = useAskBalance();
  return useCallback(
    async (isCancelled: () => boolean = () => false) => {
      try {
        let { next } = await missedEntryAction(null, null);
        while (next && !isCancelled()) {
          const answer = await ask(next.question, { cancelLabel: "Zapytaj później" });
          if (!answer || isCancelled()) return;
          const result = await missedEntryAction(next.id, answer);
          if (result.error) {
            toast.error("Nie udało się poprawić salda", { description: result.error });
            return;
          }
          next = result.next;
        }
      } catch {
        // Bez sieci nie ma o co pytać; sprawdzimy przy następnym otwarciu.
      }
    },
    [ask]
  );
}

/** To samo od razu po otwarciu aplikacji. */
export function MissedEntries() {
  const askMissed = useAskMissed();
  const starting = useStart() !== null;

  useEffect(() => {
    if (starting) return;
    let cancelled = false;
    void askMissed(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [askMissed, starting]);

  return null;
}
