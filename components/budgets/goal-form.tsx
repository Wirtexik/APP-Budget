"use client";

import { useState } from "react";

import { deleteGoalAction, saveGoalAction } from "@/app/(app)/budzety/actions";
import { AccountPicker } from "@/components/accounts/account-picker";
import { useTransferEditor } from "@/components/accounts/transfer-provider";
import { useSave } from "@/components/accounts/use-save";
import { AmountField } from "@/components/glass/amount-field";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { SheetForm } from "@/components/glass/sheet-form";
import { visibleAccounts, type Account } from "@/lib/accounts";
import { sanitizeAmountInput } from "@/lib/amount-input";
import { shiftDay, toGrosze } from "@/lib/budget";
import { MAX_GOAL_NAME, type GoalFormValues } from "@/lib/goal-input";
import { GOAL_ICONS, isGoalIcon } from "@/lib/goal-style";
import type { SavedGoal } from "@/lib/goals";
import { formatGrosze } from "@/lib/history-query";
import { cn } from "@/lib/utils";

const ICON_KEYS = Object.keys(GOAL_ICONS).filter(isGoalIcon);

const amountText = (amount: number | null) => (amount ? formatGrosze(toGrosze(amount)) : "");

function initialValues(goal: SavedGoal | null, accounts: Account[]): GoalFormValues {
  // Na cele odkłada się zwykle na konto oszczędnościowe.
  const visible = visibleAccounts(accounts);
  const place = visible.find(({ kind }) => kind === "oszczednosci") ?? visible[0];
  return {
    name: goal?.name ?? "",
    icon: goal?.icon ?? null,
    target: amountText(goal?.target ?? null),
    deadline: goal?.deadline ?? "",
    accountId: goal ? goal.account_id : (place?.id ?? null),
    opening: amountText(goal?.opening_amount ?? null),
  };
}

/** Nowy cel albo zmiana istniejącego. W skarbonce zmienia się tylko kwota i termin. */
export function GoalForm({
  goal,
  removable,
  accounts,
  today,
  onClose,
  onBusyChange,
}: {
  /** null = nowy. */
  goal: SavedGoal | null;
  /** Cel bez wpłat można usunąć; z wpłatami tylko zakończyć. */
  removable: boolean;
  accounts: Account[];
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState(() => initialValues(goal, accounts));
  const { openTransfer } = useTransferEditor();
  const piggy = goal?.is_piggy === true;
  const moved = goal !== null && !piggy && goal.saved > 0 && values.accountId !== goal.account_id;

  const { busy, notice, clearNotice, run } = useSave({
    onBusyChange,
    onDone: () => {
      onClose();
      // Cel zmienił konto, a pieniądze same tam nie przejdą.
      if (moved && goal.account_id && values.accountId) {
        openTransfer({
          from: goal.account_id,
          to: values.accountId,
          amount: formatGrosze(goal.saved),
          description: `Cel ${values.name.trim()}`,
        });
      }
    },
  });
  const set = (patch: Partial<GoalFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  return (
    <SheetForm
      title={goal ? (piggy ? goal.name : "Edytuj cel") : "Nowy cel"}
      submitLabel={goal ? "Zapisz zmiany" : "Dodaj cel"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        goal && removable && !piggy
          ? {
              label: "Usuń cel",
              question: `Na pewno usunąć cel ${goal.name}?`,
              onConfirm: () => run(() => deleteGoalAction(goal.id)),
            }
          : undefined
      }
      onSubmit={() => run(() => saveGoalAction(goal?.id ?? null, values))}
      onClose={onClose}
    >
      {!piggy && (
        <Field
          data-autofocus
          autoFocus
          label="Nazwa"
          className={SHEET_INPUT}
          autoComplete="off"
          maxLength={MAX_GOAL_NAME}
          placeholder="np. Wakacje"
          value={values.name}
          disabled={busy}
          onChange={(e) => set({ name: e.target.value })}
        />
      )}
      <AmountField
        showLabel
        label={piggy ? "Ile chcesz uzbierać? (opcjonalnie)" : "Ile chcesz uzbierać?"}
        value={values.target}
        disabled={busy}
        onChange={(target) => set({ target })}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Do kiedy (opcjonalnie)"
          type="date"
          min={shiftDay(today, 1)}
          className={SHEET_INPUT}
          value={values.deadline}
          disabled={busy}
          onChange={(e) => set({ deadline: e.target.value })}
        />
        {!piggy && (
          <Field
            label={goal ? "Odłożone na start w zł" : "Już odłożone w zł"}
            inputMode="decimal"
            className={SHEET_INPUT}
            autoComplete="off"
            placeholder="0,00"
            value={values.opening}
            disabled={busy}
            onChange={(e) => set({ opening: sanitizeAmountInput(e.target.value) })}
          />
        )}
      </div>
      {!piggy && (
        <>
          <div className="grid gap-2">
            <AccountPicker
              label="Na którym koncie leżą te pieniądze?"
              accounts={accounts}
              value={values.accountId}
              disabled={busy}
              onChange={(accountId) => set({ accountId })}
            />
            {moved && (
              <p className="text-[13px] text-ink-soft">
                Po zapisaniu otworzy się transfer między tymi kontami. Zapisz go, jeśli dopiero
                przelewasz pieniądze, a zamknij, jeśli już tam są.
              </p>
            )}
          </div>
          <fieldset disabled={busy} className="grid min-w-0 gap-2">
            <legend className="mb-2 text-sm text-ink-soft">Ikona</legend>
            <div className="flex flex-wrap gap-2">
              {ICON_KEYS.map((key) => {
                const { icon: Icon, label } = GOAL_ICONS[key];
                const active = key === (isGoalIcon(values.icon) ? values.icon : "target");
                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={label}
                    aria-pressed={active}
                    onClick={() => set({ icon: key })}
                    className={cn(
                      "grid size-10 cursor-pointer place-items-center rounded-full [&_svg]:size-[18px]",
                      active
                        ? "bg-ink text-white"
                        : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
                    )}
                  >
                    <Icon aria-hidden />
                  </button>
                );
              })}
            </div>
          </fieldset>
        </>
      )}
    </SheetForm>
  );
}
