"use client";

import { useMemo, useState } from "react";

import { deleteLimitAction, saveLimitAction } from "@/app/(app)/budzety/actions";
import { useSave } from "@/components/accounts/use-save";
import type { EditedLimit } from "@/components/budgets/budget-provider";
import { CategoryPicker } from "@/components/entry/category-picker";
import { AmountField } from "@/components/glass/amount-field";
import { SheetForm } from "@/components/glass/sheet-form";
import type { Category } from "@/lib/budget";
import { PIGGY_DEPOSIT, defaultValue, valueForCategory } from "@/lib/categories";
import { formatGrosze } from "@/lib/history-query";
import type { LimitFormValues } from "@/lib/limit-input";

/** Nowy limit albo zmiana istniejącego; kategorii zapisanego limitu się nie zmienia. */
export function LimitForm({
  limit,
  categories,
  onClose,
  onBusyChange,
}: {
  /** null = nowy. */
  limit: EditedLimit | null;
  categories: Category[];
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState<LimitFormValues>(() => ({
    amount: limit ? formatGrosze(limit.limit) : "",
    categoryValue: limit ? valueForCategory(limit.category) : null,
  }));
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });
  // Te mają już limit: zmienia się go kliknięciem na liście, a nie drugim zapisem.
  const limited = useMemo(
    () => new Set(categories.filter((c) => c.monthly_limit).map(valueForCategory)),
    [categories]
  );

  const set = (patch: Partial<LimitFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  return (
    <SheetForm
      title={limit ? `Limit ${limit.category.name}` : "Nowy limit"}
      submitLabel={limit ? "Zapisz zmiany" : "Ustaw limit"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        limit
          ? {
              label: "Usuń limit",
              question: "Usunąć limit? Wpisy w tej kategorii zostaną.",
              onConfirm: () => run(() => deleteLimitAction(limit.category.id)),
            }
          : undefined
      }
      onSubmit={() => run(() => saveLimitAction(values))}
      onClose={onClose}
    >
      <AmountField
        showLabel
        label="Kwota na miesiąc"
        value={values.amount}
        disabled={busy}
        onChange={(amount) => set({ amount })}
      />
      {!limit && (
        <CategoryPicker
          categories={categories}
          type="wydatek"
          value={values.categoryValue}
          without={limited}
          disabled={busy}
          onChange={(categoryValue) => set({ categoryValue })}
        />
      )}
      <p className="text-[13px] text-ink-soft">
        {values.categoryValue === defaultValue(PIGGY_DEPOSIT)
          ? "To plan odkładania: tyle chcesz odłożyć co miesiąc. Nie wchodzi do limitów wydatków."
          : "Obowiązuje w każdym miesiącu, dopóki go nie zmienisz."}
      </p>
    </SheetForm>
  );
}
