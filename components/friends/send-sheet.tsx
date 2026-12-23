"use client";

import { useState } from "react";

import { sendTransferAction } from "@/app/(app)/znajomi/actions";
import { useSave } from "@/components/accounts/use-save";
import { FriendPicker } from "@/components/friends/friend-picker";
import { KindPicker } from "@/components/friends/kind-picker";
import { OwnExpenseFields } from "@/components/friends/own-expense-fields";
import { AmountField } from "@/components/glass/amount-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { SheetForm } from "@/components/glass/sheet-form";
import type { Id } from "@/lib/budget";
import { MAX_DESCRIPTION } from "@/lib/entry-input";
import { guessCategory, type EntryDictionary } from "@/lib/entry-memory";
import type { SendFormValues } from "@/lib/friend-input";
import type { Friend } from "@/lib/friends";

/** Przelew do znajomego: mój wydatek i wiadomość dla drugiej osoby w jednym. */
export function SendSheet({
  friendId,
  friends,
  dictionary,
  today,
  onDone,
  onClose,
  onBusyChange,
}: {
  friendId: Id | null;
  friends: Friend[];
  dictionary: EntryDictionary;
  today: string;
  onDone: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState<SendFormValues>({
    friendId,
    kind: null,
    amount: "",
    title: "",
    categoryValue: null,
    accountId: null,
    date: today,
  });
  const [picked, setPicked] = useState(false);
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone });

  const set = (patch: Partial<SendFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  // Kategoria podpowiada się z tytułu, dopóki użytkownik sam jej nie wybierze.
  function changeTitle(title: string) {
    if (picked) return set({ title });
    const guess = guessCategory(title, dictionary);
    set({ title, categoryValue: guess?.type === "wydatek" ? guess.value : null });
  }

  return (
    <SheetForm
      title="Przelew do znajomego"
      submitLabel="Zapisz przelew"
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={() => run((answer) => sendTransferAction(values, answer))}
      onClose={onClose}
    >
      <AmountField value={values.amount} disabled={busy} onChange={(amount) => set({ amount })} />
      <FriendPicker
        label="Do kogo"
        friends={friends}
        value={values.friendId}
        disabled={busy}
        onChange={(id) => set({ friendId: id })}
      />
      <KindPicker value={values.kind} disabled={busy} onChange={(kind) => set({ kind })} />
      <Field
        label="Tytuł (zobaczy go druga osoba)"
        className={SHEET_INPUT}
        autoComplete="off"
        maxLength={MAX_DESCRIPTION}
        placeholder="np. Kolacja"
        value={values.title}
        disabled={busy}
        onChange={(e) => changeTitle(e.target.value)}
      />
      <OwnExpenseFields
        values={values}
        dictionary={dictionary}
        today={today}
        disabled={busy}
        onChange={(patch) => {
          if (patch.categoryValue !== undefined) setPicked(patch.categoryValue !== null);
          set(patch);
        }}
      />
    </SheetForm>
  );
}
