"use client";

import { useState } from "react";

import { payRequestAction } from "@/app/(app)/znajomi/actions";
import { useSave } from "@/components/accounts/use-save";
import { OwnExpenseFields } from "@/components/friends/own-expense-fields";
import { TransferSummary } from "@/components/friends/transfer-summary";
import { SheetForm } from "@/components/glass/sheet-form";
import { guessCategory, type EntryDictionary } from "@/lib/entry-memory";
import type { PayFormValues } from "@/lib/friend-input";
import type { FriendTransfer } from "@/lib/friend-transfers";
import { money } from "@/lib/money";

/** „Oddaję”: odpowiedź na prośbę. Kwotę i tytuł podała druga osoba. */
export function PaySheet({
  transfer,
  dictionary,
  today,
  onDone,
  onClose,
  onBusyChange,
}: {
  transfer: FriendTransfer;
  dictionary: EntryDictionary;
  today: string;
  onDone: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState<PayFormValues>(() => {
    const guess = guessCategory(transfer.title, dictionary);
    return {
      categoryValue: guess?.type === "wydatek" ? guess.value : null,
      accountId: null,
      date: today,
    };
  });
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone });

  return (
    <SheetForm
      title="Oddaj znajomemu"
      submitLabel={`Oddaję ${money(transfer.amount)}`}
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={() => run((answer) => payRequestAction(transfer.id, values, answer))}
      onClose={onClose}
    >
      <TransferSummary transfer={transfer} today={today} />
      <p className="text-[13px] text-ink-soft">
        Aplikacja nie wysyła pieniędzy. Zrób przelew w banku, a tutaj zapisz go jako swój wydatek.
      </p>
      <OwnExpenseFields
        values={values}
        dictionary={dictionary}
        today={today}
        disabled={busy}
        onChange={(patch) => {
          clearNotice();
          setValues((v) => ({ ...v, ...patch }));
        }}
      />
    </SheetForm>
  );
}
