"use client";

import { useState } from "react";

import { requestRefundAction } from "@/app/(app)/znajomi/actions";
import { useSave } from "@/components/accounts/use-save";
import { FriendPicker } from "@/components/friends/friend-picker";
import { AmountField } from "@/components/glass/amount-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { SheetForm } from "@/components/glass/sheet-form";
import { MAX_DESCRIPTION } from "@/lib/entry-input";
import type { RequestFormValues } from "@/lib/friend-input";
import type { Friend } from "@/lib/friends";
import { longDate } from "@/lib/piggy-bank";

/** „Poproś o zwrot”: sama prośba, bez żadnej zmiany w saldach. */
export function RequestSheet({
  initial,
  friends,
  today,
  onDone,
  onClose,
  onBusyChange,
}: {
  initial: RequestFormValues;
  friends: Friend[];
  today: string;
  onDone: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState(initial);
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone });
  const set = (patch: Partial<RequestFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  return (
    <SheetForm
      title="Poproś o zwrot"
      submitLabel="Wyślij prośbę"
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={() => run(() => requestRefundAction(values))}
      onClose={onClose}
    >
      <AmountField value={values.amount} disabled={busy} onChange={(amount) => set({ amount })} />
      <FriendPicker
        label="Kogo prosisz"
        friends={friends}
        value={values.friendId}
        disabled={busy}
        onChange={(friendId) => set({ friendId })}
      />
      <Field
        label="Za co"
        className={SHEET_INPUT}
        autoComplete="off"
        maxLength={MAX_DESCRIPTION}
        placeholder="np. Kolacja"
        value={values.title}
        disabled={busy}
        onChange={(e) => set({ title: e.target.value })}
      />
      <p className="text-[13px] text-ink-soft">
        {values.expenseDate
          ? `Druga osoba zobaczy kwotę, tytuł i dzień wydatku (${longDate(values.expenseDate, today)}).`
          : "Druga osoba zobaczy tylko kwotę i tytuł."}{" "}
        Gdy odda, wskażesz wydatek, który ten zwrot obniży.
      </p>
    </SheetForm>
  );
}
