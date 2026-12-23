"use client";

import { useId, useState } from "react";

import { deleteRuleAction, saveRuleAction } from "@/app/(app)/stale/actions";
import { AccountPicker } from "@/components/accounts/account-picker";
import { useAskMissed } from "@/components/accounts/missed-entries";
import { useSave } from "@/components/accounts/use-save";
import { CategoryPicker } from "@/components/entry/category-picker";
import { TypeSwitch } from "@/components/entry/type-switch";
import { useCategoryGuess } from "@/components/entry/use-category-guess";
import { AmountField } from "@/components/glass/amount-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { SheetForm } from "@/components/glass/sheet-form";
import { EndPicker } from "@/components/recurring/end-picker";
import { RhythmPicker } from "@/components/recurring/rhythm-picker";
import { toGrosze } from "@/lib/budget";
import { PIGGY_DEPOSIT, defaultValue, valueForCategory } from "@/lib/categories";
import { MAX_DESCRIPTION } from "@/lib/entry-input";
import type { EntryDictionary } from "@/lib/entry-memory";
import { formatGrosze } from "@/lib/history-query";
import { endModeOf } from "@/lib/recurring";
import { shownDate, type RuleFormValues } from "@/lib/recurring-input";
import { describeTerm, type Rule } from "@/lib/recurring-plan";
import { cn } from "@/lib/utils";

const BLANK: RuleFormValues = {
  amount: "",
  type: "wydatek",
  categoryValue: null,
  accountId: null,
  description: "",
  frequency: "monthly",
  intervalCount: 1,
  nextDate: "",
  endMode: "never",
  endDate: "",
  times: "",
};

function valuesOf(rule: Rule, categories: EntryDictionary["categories"]): RuleFormValues {
  const category = categories.find((c) => c.id === rule.category_id);
  const left = (rule.max_occurrences ?? 0) - rule.occurrences_count;
  return {
    amount: formatGrosze(toGrosze(rule.amount)),
    type: category?.type ?? "wydatek",
    categoryValue: category ? valueForCategory(category) : null,
    accountId: rule.account_id,
    description: rule.description ?? "",
    frequency: rule.frequency,
    intervalCount: rule.interval_count,
    nextDate: shownDate(rule),
    endMode: endModeOf(rule),
    endDate: rule.end_date?.slice(0, 10) ?? "",
    times: left > 0 ? String(left) : "",
  };
}

/** Co trzeba wiedzieć o wybranym terminie; null, gdy nic szczególnego się nie stanie. */
function dateNote({ nextDate, frequency }: RuleFormValues, rule: Rule | null, today: string) {
  if (nextDate === "") {
    return rule ? `Puste pole zostawia dotychczasowy termin: ${describeTerm(rule).toLowerCase()}.` : null;
  }
  // Przy zmianie ten wpis mógł już powstać z dawnego terminu.
  if (nextDate === today && !rule) return "Dzisiejszy wpis powstanie od razu po zapisaniu.";
  return frequency === "monthly" && Number(nextDate.slice(8)) > 28
    ? "W krótszych miesiącach termin wypadnie ostatniego dnia."
    : null;
}

function titleOf(editing: boolean, income: boolean) {
  if (editing) return income ? "Edytuj stały wpływ" : "Edytuj stałą płatność";
  return income ? "Nowy stały wpływ" : "Nowa stała płatność";
}

/** Nowa stała płatność albo zmiana istniejącej. Pyta o najbliższy termin, a nie o datę startu. */
export function RuleForm({
  rule,
  prefill,
  dictionary,
  today,
  onClose,
  onBusyChange,
}: {
  /** null = nowa. */
  rule: Rule | null;
  prefill: Partial<RuleFormValues>;
  dictionary: EntryDictionary;
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [initial] = useState(() =>
    rule ? valuesOf(rule, dictionary.categories) : { ...BLANK, ...prefill }
  );
  const [values, setValues] = useState(initial);
  const guess = useCategoryGuess(initial, {
    editing: rule !== null,
    typeChosen: rule !== null || prefill.type !== undefined,
    dictionary,
  });
  const askMissed = useAskMissed();
  const { busy, notice, clearNotice, run } = useSave({
    onBusyChange,
    onDone: () => {
      onClose();
      // Termin, który wypadł dziś, jest już wpisem, a od chwili zakupu może zależeć saldo.
      void askMissed();
    },
  });
  const suggestionsId = useId();
  const income = values.type === "przychod";
  const note = dateNote(values, rule, today);

  const set = (patch: Partial<RuleFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  return (
    <SheetForm
      title={titleOf(rule !== null, rule ? initial.type === "przychod" : income)}
      submitLabel={rule ? "Zapisz zmiany" : income ? "Dodaj wpływ" : "Dodaj płatność"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        rule
          ? {
              label: "Usuń",
              question: "Usunąć na stałe? Zapisane już wpisy zostaną.",
              onConfirm: () => run(() => deleteRuleAction(rule.id)),
            }
          : undefined
      }
      onSubmit={() => run(() => saveRuleAction(rule?.id ?? null, values))}
      onClose={onClose}
    >
      <AmountField
        value={values.amount}
        disabled={busy}
        onChange={(amount) => set({ amount })}
      />
      <TypeSwitch
        label="Rodzaj"
        value={values.type}
        onChange={(type) => set(guess.changeType(values, type))}
      />
      <Field
        label="Opis (opcjonalnie)"
        className={SHEET_INPUT}
        list={suggestionsId}
        autoComplete="off"
        maxLength={MAX_DESCRIPTION}
        placeholder={income ? "np. Wypłata" : "np. Internet"}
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
            Kwota będzie trafiać do skarbonki. To odłożone pieniądze, więc nie liczą się jako
            wydatek.
          </p>
        )}
      </div>

      <AccountPicker
        accounts={dictionary.accounts}
        value={values.accountId}
        disabled={busy}
        onChange={(accountId) => set({ accountId })}
      />

      <RhythmPicker
        frequency={values.frequency}
        intervalCount={values.intervalCount}
        rule={rule}
        disabled={busy}
        onChange={set}
      />
      <div className="grid gap-2">
        <Field
          label={income ? "Najbliższy wpływ" : "Najbliższa płatność"}
          type="date"
          min={today}
          className={cn(SHEET_INPUT, "sm:w-52")}
          value={values.nextDate}
          disabled={busy}
          onChange={(e) => set({ nextDate: e.target.value })}
        />
        {note && <p className="text-[13px] text-ink-soft">{note}</p>}
      </div>
      <EndPicker
        values={values}
        again={rule !== null}
        min={values.nextDate || today}
        disabled={busy}
        onChange={set}
      />

      {rule && (
        <p className="text-[13px] text-ink-soft">
          Zmiany dotyczą następnych wpisów. Te, które już powstały, zostają bez zmian.
        </p>
      )}
    </SheetForm>
  );
}
