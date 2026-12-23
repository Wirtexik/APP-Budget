"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Trash2, X } from "lucide-react";

import { CategoryPicker } from "@/components/entry/category-picker";
import { glassButton } from "@/components/glass/button";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { Segmented } from "@/components/glass/segmented";
import { sanitizeAmountInput } from "@/lib/amount-input";
import { dateKey, parseDateKey, type CategoryType } from "@/lib/budget";
import { MAX_DESCRIPTION, type EntryFormValues } from "@/lib/entry-input";
import { guessCategory, type EntryDictionary } from "@/lib/entry-memory";
import { useKeyboardInset } from "@/lib/hooks/use-keyboard-inset";
import { cn } from "@/lib/utils";

const TYPES: { value: CategoryType; label: string }[] = [
  { value: "wydatek", label: "Wydatek" },
  { value: "przychod", label: "Przychód" },
];

const dayBefore = (key: string) => {
  const day = parseDateKey(key);
  return dateKey(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1));
};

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
  /** Zwraca komunikat błędu albo null po zapisie. */
  onSubmit: (values: EntryFormValues) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState(initial);
  const [picked, setPicked] = useState(editing || initial.categoryValue !== null);
  const [typePicked, setTypePicked] = useState(typeChosen);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const suggestionsId = useId();
  const keyboard = useKeyboardInset();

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

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    run(() => onSubmit(values));
  }

  const yesterday = dayBefore(today);

  return (
    <form onSubmit={handleSubmit} className="flex h-full max-h-dvh flex-col sm:max-h-[88dvh]">
      <header className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
        <h2 className="text-xl font-semibold tracking-[-0.02em]">
          {editing ? "Edytuj wpis" : "Nowy wpis"}
        </h2>
        <button
          type="button"
          aria-label="Zamknij"
          disabled={busy}
          onClick={onClose}
          className="-mr-2 grid size-11 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-5 pt-3 pb-5 sm:px-7">
        <label className="flex items-baseline gap-2 border-b border-ink-line pb-2 focus-within:border-ink">
          <span className="sr-only">Kwota w złotych</span>
          <input
            data-autofocus
            data-bare
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="next"
            placeholder="0,00"
            value={values.amount}
            disabled={busy}
            onChange={(e) => set({ amount: sanitizeAmountInput(e.target.value) })}
            className="w-full min-w-0 bg-transparent text-[44px] leading-tight font-semibold tracking-[-0.04em] tabular-nums placeholder:text-ink/25"
          />
          <span aria-hidden className="text-2xl font-medium text-ink-soft">
            zł
          </span>
        </label>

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

        <div className="flex flex-wrap items-end gap-2">
          <Field
            label="Data"
            type="date"
            required
            className={cn(SHEET_INPUT, "w-44")}
            value={values.date}
            disabled={busy}
            onChange={(e) => set({ date: e.target.value })}
          />
          {[
            ["Dziś", today],
            ["Wczoraj", yesterday],
          ].map(([label, date]) => (
            <button
              key={label}
              type="button"
              aria-pressed={values.date === date}
              disabled={busy}
              onClick={() => set({ date })}
              className={cn(
                "h-[50px] cursor-pointer rounded-2xl px-4 text-[15px] font-medium transition-colors",
                values.date === date ? "bg-ink text-white" : "bg-ink/7 hover:bg-ink/12"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <footer
        className="border-t border-ink-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7"
        style={keyboard ? { marginBottom: keyboard } : undefined}
      >
        {error && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-danger">
            {error}
          </p>
        )}
        {confirming ? (
          <div className="drop flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-[15px] font-medium">Na pewno usunąć ten wpis?</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className={glassButton({ tone: "quiet" })}
            >
              Zostaw
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(onDelete)}
              className={glassButton({ tone: "danger" })}
            >
              {busy ? "Usuwanie…" : "Usuń wpis"}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2">
            {editing && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(true)}
                className={cn(glassButton({ tone: "quiet" }), "text-danger sm:mr-auto")}
              >
                <Trash2 aria-hidden />
                Usuń
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className={cn(glassButton(), "flex-1 sm:min-w-44 sm:flex-none")}
            >
              {busy ? "Zapisywanie…" : editing ? "Zapisz zmiany" : "Dodaj wpis"}
            </button>
          </div>
        )}
      </footer>
    </form>
  );
}
