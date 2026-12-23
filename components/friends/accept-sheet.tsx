"use client";

import { useCallback, useState } from "react";

import { acceptTransferAction } from "@/app/(app)/znajomi/actions";
import { AccountPicker } from "@/components/accounts/account-picker";
import { useSave } from "@/components/accounts/use-save";
import { ExpensePicker, type RefundChoice } from "@/components/friends/expense-picker";
import { TransferSummary } from "@/components/friends/transfer-summary";
import { SheetForm } from "@/components/glass/sheet-form";
import type { Account } from "@/lib/accounts";
import { failed } from "@/lib/action-result";
import type { Id } from "@/lib/budget";
import type { FriendTransfer } from "@/lib/friend-transfers";
import { money } from "@/lib/money";

/** „Przyjmij”: konto, a przy zwrocie także wydatek, który obniży. */
export function AcceptSheet({
  transfer,
  accounts,
  today,
  onDone,
  onClose,
  onBusyChange,
}: {
  transfer: FriendTransfer;
  accounts: Account[];
  today: string;
  onDone: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [accountId, setAccountId] = useState<Id | null>(null);
  const [choice, setChoice] = useState<RefundChoice | null>(
    transfer.kind === "darowizna" ? "przychod" : null
  );
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone });
  const suggest = useCallback((id: Id) => setChoice((current) => current ?? id), []);

  function submit() {
    run(async (answer) => {
      if (choice === null) return failed("Wybierz wydatek albo zapisz ten zwrot jako przychód.");
      const expenseId = choice === "przychod" ? null : choice;
      return acceptTransferAction(
        transfer.id,
        { amount: transfer.amount, accountId, expenseId },
        answer
      );
    });
  }

  return (
    <SheetForm
      title={transfer.kind === "zwrot" ? "Przyjmij zwrot" : "Przyjmij darowiznę"}
      submitLabel={`Przyjmij ${money(transfer.amount)}`}
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={submit}
      onClose={onClose}
    >
      <TransferSummary transfer={transfer} today={today} />
      {transfer.kind === "zwrot" && (
        <ExpensePicker
          transfer={transfer}
          today={today}
          value={choice}
          disabled={busy}
          onSuggest={suggest}
          onChange={(next) => {
            clearNotice();
            setChoice(next);
          }}
        />
      )}
      <AccountPicker
        label="Na które konto wpłynęło?"
        accounts={accounts}
        value={accountId}
        disabled={busy}
        onChange={(id) => {
          clearNotice();
          setAccountId(id);
        }}
      />
      {choice === "przychod" && (
        <p className="text-[13px] text-ink-soft">
          Zapisze się jako przychód w kategorii „Inne przychody”. Kategorię zmienisz potem we
          wpisie.
        </p>
      )}
    </SheetForm>
  );
}
