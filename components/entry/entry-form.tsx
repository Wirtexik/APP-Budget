"use client";

import { useId, useState, useTransition } from "react";

import { AccountPicker } from "@/components/accounts/account-picker";
import { CategoryPicker } from "@/components/entry/category-picker";
import { AmountField } from "@/components/glass/amount-field";
import { DateField } from "@/components/glass/date-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { Segmented } from "@/components/glass/segmented";
import { SheetForm } from "@/components/glass/sheet-form";
import type { CategoryType } from "@/lib/budget";
import { MAX_DESCRIPTION, type EntryFormValues } from "@/lib/entry-input";
import { guessCategory, type EntryDictionary } from "@/lib/entry-memory";

const TYPES: { value: CategoryType; label: string }[] = [
  { value: "wydatek", label: "Wydatek" },
  { value: "przychod", label: "Przychód" },
];

// Formularz wpisu. Przy nowym wpisie kategoria podpowiada się z opisu, dopóki
// użytkownik sam jej nie wybierze. Przy edycji zmiana typu czyści kategorię,
// a powrót do pierwotnego typu ją przywraca.
export function EntryForm({
  editing,
  typeChosen,
  initial,
  dictionary,
  today,
  onSubmit,
  onDelete,
  onClose,
  onBusyChange,
}: {
  editing: boolean;
  /** Typ wybrał użytkownik, więc podpowiedź z opisu go nie zmieni. */
  typeChosen: boolean;
  initial: EntryFormValues;
  dictionary: EntryDictionary;
  today: string;
  /** Zwraca komunikat błędu; null po zapisie albo po powrocie z pytania o saldo. */
  onSubmit: (values: EntryFormValues) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState(initial);
  const [picked, setPicked] = useState(editing || initial.categoryValue !== null);
  const [typePicked, setTypePicked] = useState(typeChosen);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const suggestionsId = useId();

  const set = (patch: Partial<EntryFormValues>) => {
    setError(null);
    setValues((v) => ({ ...v, ...patch }));
  };

  function changeType(type: CategoryType) {
    if (type === values.type) return;
    setTypePicked(true);
    setPicked(false);
    const guess = editing ? null : guessCategory(values.description, dictionary);
    set({
      type,
      categoryValue:
        editing && type === initial.type
          ? initial.categoryValue
          : guess?.type === type
            ? guess.value
            : null,
    });
  }

  function changeDescription(description: string) {
    if (picked) return set({ description });
    const guess = guessCategory(description, dictionary);
    if (!guess) return set({ description, categoryValue: null });
    // Wybrany ręcznie typ zostaje; podpowiadamy tylko kategorię tego typu.
    if (typePicked && guess.type !== values.type) return set({ description, categoryValue: null });
    set({ description, type: guess.type, categoryValue: guess.value });
  }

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
        editing
          ? {
              label: "Usuń wpis",
              question: "Na pewno usunąć ten wpis?",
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

      <Segmented solid label="Rodzaj wpisu" options={TYPES} value={values.type} onChange={changeType} />

      <Field
        label="Opis (opcjonalnie)"
        className={SHEET_INPUT}
        list={suggestionsId}
        autoComplete="off"
        maxLength={MAX_DESCRIPTION}
        placeholder="np. Kawa"
        value={values.description}
        disabled={busy}
        onChange={(e) => changeDescription(e.target.value)}
      />
      <datalist id={suggestionsId}>
        {dictionary.memory.slice(0, 100).map(({ text }) => (
          <option key={text} value={text} />
        ))}
      </datalist>

      <CategoryPicker
        // Nowy typ to inny zestaw kategorii, więc i pole „Nowa” zaczyna od zera.
        key={values.type}
        categories={dictionary.categories}
        type={values.type}
        value={values.categoryValue}
        disabled={busy}
        onChange={(categoryValue) => {
          setPicked(categoryValue !== null);
          set({ categoryValue });
        }}
      />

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
    </SheetForm>
  );
}
