"use client";

import { useState } from "react";

import { deleteTransferAction, saveTransferAction } from "@/app/(app)/konta/actions";
import { useSave } from "@/components/accounts/use-save";
import { visibleAccounts, type Account } from "@/lib/accounts";
import { toGrosze } from "@/lib/budget";
import { formatGrosze } from "@/lib/history-query";
import type { TransferFormValues } from "@/lib/transfer-input";
import type { Transfer } from "@/lib/transfers";

const amountText = (amount: number) => formatGrosze(toGrosze(amount));

const valuesOf = (transfer: Transfer): TransferFormValues => ({
  from: transfer.from_account_id,
  to: transfer.to_account_id,
  amount: amountText(transfer.amount),
  date: transfer.date.slice(0, 10),
  fee: transfer.fee === null ? "" : amountText(transfer.fee),
  description: transfer.description ?? "",
});

// Domyślnie z pierwszego konta (głównego) na drugie, jak w prototypie.
function blankValues(accounts: Account[], today: string): TransferFormValues {
  const [first, second] = visibleAccounts(accounts);
  return {
    from: first?.id ?? "",
    to: second?.id ?? "",
    amount: "",
    date: today,
    fee: "",
    description: "",
  };
}

/** Pola i zapis transferu, wspólne dla okna i formularza w widoku Konta. */
export function useTransferForm({
  transfer,
  initial,
  accounts,
  today,
  onBusyChange,
  onDone,
}: {
  /** null = nowy. */
  transfer: Transfer | null;
  /** Wypełnione pola nowego transferu. */
  initial?: Partial<TransferFormValues>;
  accounts: Account[];
  today: string;
  onBusyChange?: (busy: boolean) => void;
  onDone?: () => void;
}) {
  const [values, setValues] = useState(() =>
    transfer ? valuesOf(transfer) : { ...blankValues(accounts, today), ...initial }
  );
  const { busy, notice, clearNotice, run } = useSave({
    onBusyChange,
    onDone: () => {
      // Formularz w Kontach zostaje na ekranie, gotowy na następny transfer.
      setValues(({ from, to }) => ({ ...blankValues(accounts, today), from, to }));
      onDone?.();
    },
  });

  return {
    values,
    set: (patch: Partial<TransferFormValues>) => {
      clearNotice();
      setValues((v) => ({ ...v, ...patch }));
    },
    notice,
    busy,
    /** `confirmed` – zapisz, choć na koncie jest za mało. */
    submit: (confirmed: boolean) =>
      run((answer) => saveTransferAction(transfer?.id ?? null, values, confirmed, answer)),
    remove: () => run((answer) => deleteTransferAction(transfer?.id, answer)),
  };
}
