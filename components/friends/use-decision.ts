"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { useAnsweredSave } from "@/components/accounts/balance-question";
import { useNotifications } from "@/components/notifications/notifications-provider";
import type { ActionResult } from "@/lib/action-result";
import type { BalanceAnswer } from "@/lib/balance-question";

/**
 * Decyzja jednym kliknięciem, bez formularza. Błąd jest w komunikacie, bo zwykle znaczy,
 * że druga osoba była szybsza; lista odświeża się także wtedy.
 */
export function useDecision() {
  const save = useAnsweredSave();
  const { reload } = useNotifications();
  const [busy, startTransition] = useTransition();

  const decide = (action: (answer: BalanceAnswer | null) => Promise<ActionResult>) =>
    startTransition(async () => {
      const saved = await save(action);
      // Bez odpowiedzi na pytanie o saldo nic się nie zapisało.
      if (!saved) return;
      const { error, message, note } = saved.result;
      if (error !== null) toast.error(error);
      else toast.success(message, { description: note });
      await reload();
    });

  return { busy, decide };
}
