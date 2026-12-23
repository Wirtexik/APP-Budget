"use client";

import { useEffect } from "react";
import { toast } from "sonner";

import { missedEntryAction } from "@/app/(app)/konta/actions";
import { useAskBalance } from "@/components/accounts/balance-question";
import { useStart } from "@/components/start/start-store";

/**
 * Po otwarciu aplikacji pyta o wpisy dodane poza wersją 2.0 (stara aplikacja, zlecenie
 * stałe) z datą dnia, w którym ustawiono saldo. Bez odpowiedzi wróci następnym razem.
 */
export function MissedEntries() {
  const ask = useAskBalance();
  const starting = useStart() !== null;

  useEffect(() => {
    if (starting) return;
    let cancelled = false;
    void (async () => {
      try {
        let { next } = await missedEntryAction(null, null);
        while (next && !cancelled) {
          const answer = await ask(next.question, { cancelLabel: "Zapytaj później" });
          if (!answer || cancelled) return;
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
    })();
    return () => {
      cancelled = true;
    };
  }, [ask, starting]);

  return null;
}
