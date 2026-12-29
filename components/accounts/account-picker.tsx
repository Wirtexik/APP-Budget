"use client";

import { sheetChip } from "@/components/glass/chip";
import { accountStyle } from "@/lib/account-style";
import { accountChoices, findAccount, type Account } from "@/lib/accounts";
import type { Id } from "@/lib/budget";

/** Konto wpisu jako przyciski. Bez wyboru (`null`) zaznaczone jest główne. */
export function AccountPicker({
  label = "Konto",
  accounts,
  value,
  disabled,
  onChange,
}: {
  label?: string;
  accounts: Account[];
  value: Id | null;
  disabled: boolean;
  onChange: (id: Id) => void;
}) {
  const chosen = findAccount(accounts, value);
  const choices = accountChoices(accounts, chosen?.id);
  // Z jednym kontem nie ma czego wybierać.
  if (choices.length < 2) return null;

  return (
    <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((account) => {
          const active = account.id === chosen?.id;
          const { icon: Icon } = accountStyle(account);
          return (
            <button
              key={account.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(account.id)}
              className={sheetChip(active)}
            >
              <Icon aria-hidden />
              <span className="truncate">{account.name}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
