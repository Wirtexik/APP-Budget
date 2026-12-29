"use client";

import { useState } from "react";

import { deleteAccountAction, saveAccountAction } from "@/app/(app)/konta/actions";
import { AccountIcon } from "@/components/accounts/account-icon";
import { useSave } from "@/components/accounts/use-save";
import { sheetChip } from "@/components/glass/chip";
import { ColorPicker } from "@/components/glass/color-picker";
import { Field, SHEET_INPUT } from "@/components/glass/field";
import { IconPicker } from "@/components/glass/icon-picker";
import { SheetForm } from "@/components/glass/sheet-form";
import { Switch } from "@/components/glass/switch";
import { MAX_ACCOUNT_NAME, type AccountFormValues } from "@/lib/account-input";
import { ACCOUNT_ICONS, defaultIcon, isAccountIcon } from "@/lib/account-style";
import { ACCOUNT_KINDS, type AccountWithBalance } from "@/lib/accounts";
import { sanitizeBalanceInput } from "@/lib/amount-input";
import { signedMoney } from "@/lib/money";

const initialValues = (account: AccountWithBalance | null, today: string): AccountFormValues => ({
  name: account?.name ?? "",
  kind: account?.kind ?? "bank",
  icon: account?.icon ?? null,
  color: account?.color ?? null,
  hidden: account?.is_hidden ?? false,
  balance: "",
  date: today,
});

/** Nowe konto (z saldem początkowym) albo edycja istniejącego. */
export function AccountForm({
  account,
  today,
  onClose,
  onBusyChange,
}: {
  /** null = nowe. */
  account: AccountWithBalance | null;
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState(() => initialValues(account, today));
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });

  const set = (patch: Partial<AccountFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };
  // Do konta głównego trafiają wpisy bez konta, więc nie da się go schować ani usunąć.
  const optional = account && !account.is_main ? account : null;

  return (
    <SheetForm
      title={account ? "Edytuj konto" : "Nowe konto"}
      submitLabel={account ? "Zapisz zmiany" : "Dodaj konto"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        optional
          ? {
              label: "Usuń konto",
              question: `Na pewno usunąć konto ${optional.name}?`,
              onConfirm: () => run(() => deleteAccountAction(optional.id)),
            }
          : undefined
      }
      onSubmit={() => run(() => saveAccountAction(account?.id ?? null, values))}
      onClose={onClose}
    >
      <div className="flex items-end gap-3">
        <AccountIcon
          account={values}
          className="size-[50px] shadow-[inset_0_0_0_1px_var(--ink-line)] [&_svg]:size-[22px]"
        />
        <div className="min-w-0 flex-1">
          <Field
            // Pierwszy atrybut działa po otwarciu okna, drugi po przejściu z salda do edycji.
            data-autofocus
            autoFocus
            label="Nazwa"
            className={SHEET_INPUT}
            autoComplete="off"
            maxLength={MAX_ACCOUNT_NAME}
            placeholder="np. Revolut"
            value={values.name}
            disabled={busy}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
      </div>

      <fieldset disabled={busy} className="grid min-w-0 gap-2">
        <legend className="mb-2 text-sm text-ink-soft">Rodzaj</legend>
        <div className="flex flex-wrap gap-2">
          {ACCOUNT_KINDS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === values.kind}
              onClick={() => set({ kind: value })}
              className={sheetChip(value === values.kind)}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Bez wyboru ikona idzie za rodzajem konta. */}
      <IconPicker
        icons={ACCOUNT_ICONS}
        value={isAccountIcon(values.icon) ? values.icon : defaultIcon(values.kind)}
        disabled={busy}
        onChange={(icon) => set({ icon })}
      />
      <ColorPicker value={values.color} disabled={busy} onChange={(color) => set({ color })} />

      {!account && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <Field
            label="Saldo w zł"
            className={SHEET_INPUT}
            autoComplete="off"
            placeholder="0,00"
            value={values.balance}
            disabled={busy}
            onChange={(e) => set({ balance: sanitizeBalanceInput(e.target.value) })}
          />
          <Field
            label="Na dzień"
            type="date"
            required
            max={today}
            className={SHEET_INPUT}
            value={values.date}
            disabled={busy}
            onChange={(e) => set({ date: e.target.value })}
          />
          <p className="col-span-2 text-[13px] text-ink-soft">
            {values.date === today
              ? "Podaj, ile masz tam teraz."
              : "Podaj, ile było rano tego dnia. Policzą się wszystkie wpisy z tą datą i późniejsze."}
          </p>
        </div>
      )}

      {optional && (
        <div>
          <Switch
            label="Schowaj konto"
            checked={values.hidden}
            onChange={(hidden) => set({ hidden })}
          />
          <p className="text-[13px] text-ink-soft">
            Zniknie z list wyboru i z sumy „Masz razem”, a jego wpisy zostaną.
            {values.hidden &&
              !optional.is_hidden &&
              optional.balance !== 0 &&
              ` Suma zmieni się o ${signedMoney(-optional.balance)}.`}
          </p>
        </div>
      )}
    </SheetForm>
  );
}
