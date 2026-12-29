"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { useAnsweredSave } from "@/components/accounts/balance-question";
import { useDictionary } from "@/components/entry/dictionary-provider";
import { useNotifications } from "@/components/notifications/notifications-provider";
import type { ActionResult } from "@/lib/action-result";
import type { BalanceAnswer } from "@/lib/balance-question";

export interface SaveNotice {
  text: string;
  /** To ostrzeżenie, nie błąd: kolejny zapis ma przejść z potwierdzeniem. */
  confirm: boolean;
}

/**
 * Zapis z okna: w trakcie formularz jest zablokowany, błąd zostaje w formularzu, a po
 * sukcesie jest komunikat, świeże listy do wyboru i powiadomienia. Widok odświeża sama
 * akcja serwera.
 */
export function useSave({
  onBusyChange,
  onDone,
  onError,
}: {
  onBusyChange?: (busy: boolean) => void;
  onDone?: () => void;
  /** Przycisk bez formularza nie ma gdzie pokazać błędu, więc pokazuje go sam. */
  onError?: (text: string) => void;
}) {
  const { reload } = useDictionary();
  const { reload: reloadNotifications } = useNotifications();
  const save = useAnsweredSave();
  const [notice, setNotice] = useState<SaveNotice | null>(null);
  // Odpowiedź o saldzie sprzed ostrzeżenia: potwierdzony zapis nie pyta drugi raz.
  const [answer, setAnswer] = useState<BalanceAnswer | null>(null);
  const [busy, startTransition] = useTransition();

  function clear() {
    setNotice(null);
    setAnswer(null);
  }

  function run(action: (answer: BalanceAnswer | null) => Promise<ActionResult>) {
    onBusyChange?.(true);
    startTransition(async () => {
      const saved = await save(action, answer);
      onBusyChange?.(false);
      if (!saved) return;
      const { error, message, note, confirm = false } = saved.result;
      if (error !== null && onError) return onError(error);
      if (error !== null || confirm) {
        setNotice({ text: error ?? message, confirm });
        setAnswer(saved.answer);
        return;
      }
      clear();
      toast.success(message, { description: note });
      void reload();
      void reloadNotifications();
      onDone?.();
    });
  }

  return { busy, notice, clearNotice: clear, run };
}
