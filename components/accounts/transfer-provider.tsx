"use client";

// Okno transferu, dostępne z każdego widoku. Stoi w powłoce; widoki otwierają je
// przez `useTransferEditor()`.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { TransferSheet } from "@/components/accounts/transfer-sheet";
import { DictionaryStatus, useDictionary } from "@/components/entry/dictionary-provider";
import { glassButton } from "@/components/glass/button";
import { GlassDialog } from "@/components/glass/dialog";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import { visibleAccounts } from "@/lib/accounts";
import { warsawToday } from "@/lib/today";
import type { TransferFormValues } from "@/lib/transfer-input";
import type { Transfer } from "@/lib/transfers";

interface TransferEditor {
  /** Nowy transfer, opcjonalnie z wypełnionymi polami. */
  openTransfer: (initial?: Partial<TransferFormValues>) => void;
  editTransfer: (transfer: Transfer) => void;
}

const TransferContext = createContext<TransferEditor | null>(null);

export function useTransferEditor(): TransferEditor {
  const editor = useContext(TransferContext);
  if (!editor) throw new Error("useTransferEditor działa tylko wewnątrz <TransferProvider>.");
  return editor;
}

/** Zamiast formularza, gdy nie ma między czym przelewać. */
function NotEnoughAccounts({ none, onClose }: { none: boolean; onClose: () => void }) {
  return (
    <div className="grid justify-items-center gap-4 px-6 py-16 text-center">
      <p className="max-w-sm text-[15px]">
        {none
          ? "Nie udało się wczytać kont. Odśwież stronę i spróbuj ponownie."
          : "Do transferu potrzebne są dwa konta. Drugie dodasz w widoku Konta."}
      </p>
      <button type="button" onClick={onClose} className={glassButton({ tone: "quiet" })}>
        Zamknij
      </button>
    </div>
  );
}

export function TransferProvider({ children }: { children: ReactNode }) {
  const { dictionary } = useDictionary();
  // `key` wymusza świeży formularz przy każdym otwarciu.
  const [sheet, setSheet] = useState<{
    key: number;
    open: boolean;
    transfer: Transfer | null;
    initial?: Partial<TransferFormValues>;
  }>({ key: 0, open: false, transfer: null });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback(
    (transfer: Transfer | null, initial?: Partial<TransferFormValues>) => {
      setToday(warsawToday());
      setSheet((s) => ({ key: s.key + 1, open: true, transfer, initial }));
    },
    []
  );
  const close = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);
  const editor = useMemo<TransferEditor>(
    () => ({
      openTransfer: (initial) => open(null, initial),
      editTransfer: (transfer) => open(transfer),
    }),
    [open]
  );

  // Istniejący transfer da się edytować także wtedy, gdy jego konta schowano.
  const possible =
    sheet.transfer !== null || visibleAccounts(dictionary?.accounts ?? []).length > 1;

  return (
    <TransferContext.Provider value={editor}>
      {children}
      <GlassDialog
        open={sheet.open}
        onClose={close}
        locked={busy}
        label={sheet.transfer ? "Edytuj transfer" : "Transfer między kontami"}
        className={FORM_SHEET}
      >
        {sheet.key > 0 &&
          (!dictionary ? (
            <DictionaryStatus onClose={close} />
          ) : possible ? (
            <TransferSheet
              key={sheet.key}
              transfer={sheet.transfer}
              initial={sheet.initial}
              accounts={dictionary.accounts}
              today={today}
              onClose={close}
              onBusyChange={setBusy}
            />
          ) : (
            <NotEnoughAccounts none={dictionary.accounts.length === 0} onClose={close} />
          ))}
      </GlassDialog>
    </TransferContext.Provider>
  );
}
