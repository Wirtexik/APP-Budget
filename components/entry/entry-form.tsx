"use client";

import { useId, useState, useTransition } from "react";
import { HandCoins } from "lucide-react";

import { AccountPicker } from "@/components/accounts/account-picker";
import { CategoryPicker } from "@/components/entry/category-picker";
import { EntryStory } from "@/components/entry/entry-story";
import { TypeSwitch } from "@/components/entry/type-switch";
import { useCategoryGuess } from "@/components/entry/use-category-guess";
import { AmountField } from "@/components/glass/amount-field";
import { glassButton } from "@/components/glass/button";
import { DateField } from "@/components/glass/date-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { SheetForm } from "@/components/glass/sheet-form";
import { toGrosze, type Entry } from "@/lib/budget";
import { PIGGY_DEPOSIT, defaultValue } from "@/lib/categories";
import { MAX_DESCRIPTION, type EntryFormValues } from "@/lib/entry-input";
import type { EntryDictionary } from "@/lib/entry-memory";
import { removalQuestion } from "@/lib/entry-message";

// Formularz wpisu. Przy nowym wpisie kategoria podpowiada się z opisu, dopóki
// użytkownik sam jej nie wybierze. Przy edycji zmiana typu czyści kategorię,
// a powrót do pierwotnego typu ją przywraca.
export function EntryForm({
  entry,
  typeChosen,
  initial,
  dictionary,
  today,
  onSubmit,
  onDelete,
  onAskRefund,
  onClose,
  onBusyChange,
}: {
  /** Edytowany wpis; null = nowy. */
  entry: Entry | null;
  /** Typ wybrał użytkownik, więc podpowiedź z opisu go nie zmieni. */
  typeChosen: boolean;
  initial: EntryFormValues;
  dictionary: EntryDictionary;
  today: string;
  /** Zwraca komunikat błędu; null po zapisie albo po powrocie z pytania o saldo. */
  onSubmit: (values: EntryFormValues) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  /** „Poproś o zwrot”; bez znajomych nie ma kogo prosić. */
  onAskRefund?: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const editing = entry !== null;
  // Rodzaj przelewu ze znajomym i wydatku, z którego coś wróciło, jest ustalony.
  const fixedType =
    entry !== null && (entry.friend_transfer_id !== null || toGrosze(entry.refunded) > 0);
  const [values, setValues] = useState(initial);
  const guess = useCategoryGuess(initial, { editing, typeChosen, dictionary });
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const suggestionsId = useId();

  const set = (patch: Partial<EntryFormValues>) => {
    setError(null);
    setValues((v) => ({ ...v, ...patch }));
  };

  function run(work: () => Promise<string | null>) {
    onBusyChange(true);
    startTransition(async () => {
      const failure = await work();
      onBusyChange(false);
      if (failure) setError(failure);
    });
  }

  return (
    <SheetForm
      title={editing ? "Edytuj wpis" : "Nowy wpis"}
      submitLabel={editing ? "Zapisz zmiany" : "Dodaj wpis"}
      busy={busy}
      error={error}
      removal={
        entry
          ? {
              label: "Usuń wpis",
              question: removalQuestion(entry),
              onConfirm: () => run(onDelete),
            }
          : undefined
      }
      onSubmit={() => run(() => onSubmit(values))}
      onClose={onClose}
    >
      <AmountField
        value={values.amount}
        disabled={busy}
        onChange={(amount) => set({ amount })}
      />

      {entry && <EntryStory entry={entry} />}

      {!fixedType && (
        <TypeSwitch
          label="Rodzaj wpisu"
          value={values.type}
          onChange={(type) => set(guess.changeType(values, type))}
        />
      )}

      <Field
        label="Opis (opcjonalnie)"
        className={SHEET_INPUT}
        list={suggestionsId}
        autoComplete="off"
        maxLength={MAX_DESCRIPTION}
        placeholder="np. Kawa"
        value={values.description}
        disabled={busy}
        onChange={(e) => set(guess.changeDescription(values, e.target.value))}
      />
      <datalist id={suggestionsId}>
        {dictionary.memory.slice(0, 100).map(({ text }) => (
          <option key={text} value={text} />
        ))}
      </datalist>

      <div className="grid gap-2">
        <CategoryPicker
          // Nowy typ to inny zestaw kategorii, więc i pole „Nowa” zaczyna od zera.
          key={values.type}
          categories={dictionary.categories}
          type={values.type}
          value={values.categoryValue}
          disabled={busy}
          onChange={(categoryValue) => set(guess.pickCategory(categoryValue))}
        />
        {values.categoryValue === defaultValue(PIGGY_DEPOSIT) && (
          <p className="text-[13px] text-ink-soft">
            Kwota trafi do skarbonki. To odłożone pieniądze, więc nie liczą się jako wydatek.
          </p>
        )}
      </div>

      <AccountPicker
        accounts={dictionary.accounts}
        value={values.accountId}
        disabled={busy}
        onChange={(accountId) => set({ accountId })}
      />

      <DateField
        value={values.date}
        today={today}
        disabled={busy}
        onChange={(date) => set({ date })}
      />

      {onAskRefund && editing && values.type === "wydatek" && (
        <button
          type="button"
          disabled={busy}
          onClick={onAskRefund}
          className={glassButton({ tone: "quiet", className: "justify-self-start" })}
        >
          <HandCoins aria-hidden />
          Poproś znajomego o zwrot
        </button>
      )}
    </SheetForm>
  );
}
