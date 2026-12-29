"use client";

import { AccountSelect } from "@/components/accounts/account-select";
import { useTransferForm } from "@/components/accounts/use-transfer-form";
import { AmountField } from "@/components/glass/amount-field";
import { DateField } from "@/components/glass/date-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { SheetForm } from "@/components/glass/sheet-form";
import type { Account } from "@/lib/accounts";
import { sanitizeAmountInput } from "@/lib/amount-input";
import { MAX_DESCRIPTION } from "@/lib/entry-input";
import type { TransferFormValues } from "@/lib/transfer-input";
import type { Transfer } from "@/lib/transfers";

/** Transfer w oknie: nowy z Pulpitu albo edycja z listy. */
export function TransferSheet({
  transfer,
  initial,
  accounts,
  today,
  onClose,
  onBusyChange,
}: {
  /** null = nowy. */
  transfer: Transfer | null;
  initial?: Partial<TransferFormValues>;
  accounts: Account[];
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { values, set, notice, busy, submit, remove } = useTransferForm({
    transfer,
    initial,
    accounts,
    today,
    onBusyChange,
    onDone: onClose,
  });

  return (
    <SheetForm
      title={transfer ? "Edytuj transfer" : "Transfer między kontami"}
      submitLabel={notice?.confirm ? "Zapisz mimo to" : transfer ? "Zapisz zmiany" : "Przelej"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        transfer
          ? {
              label: "Usuń transfer",
              question: transfer.fee === null ? "Na pewno usunąć ten transfer?" : "Usunąć transfer razem z opłatą?",
              onConfirm: remove,
            }
          : undefined
      }
      onSubmit={() => submit(notice?.confirm === true)}
      onClose={onClose}
    >
      <AmountField
        value={values.amount}
        disabled={busy}
        onChange={(amount) => set({ amount })}
      />
      <div className="grid grid-cols-2 gap-3">
        <AccountSelect
          label="Z konta"
          className={SHEET_INPUT}
          accounts={accounts}
          value={values.from}
          disabled={busy}
          onChange={(from) => set({ from })}
        />
        <AccountSelect
          label="Na konto"
          className={SHEET_INPUT}
          accounts={accounts}
          value={values.to}
          disabled={busy}
          onChange={(to) => set({ to })}
        />
      </div>
      <DateField
        value={values.date}
        today={today}
        disabled={busy}
        onChange={(date) => set({ date })}
      />
      <Field
        label="Opis (opcjonalnie)"
        className={SHEET_INPUT}
        autoComplete="off"
        maxLength={MAX_DESCRIPTION}
        placeholder="np. Na wakacje"
        value={values.description}
        disabled={busy}
        onChange={(e) => set({ description: e.target.value })}
      />
      <Field
        label="Opłata w zł (opcjonalnie)"
        className={SHEET_INPUT}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        value={values.fee}
        disabled={busy}
        onChange={(e) => set({ fee: sanitizeAmountInput(e.target.value) })}
      />
      <p className="text-[13px] text-ink-soft">
        Transfer nie liczy się jako wydatek ani przychód. Opłata zapisze się osobno jako wydatek
        w Rachunkach.
      </p>
    </SheetForm>
  );
}
