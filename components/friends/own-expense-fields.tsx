"use client";

import { AccountPicker } from "@/components/accounts/account-picker";
import { CategoryPicker } from "@/components/entry/category-picker";
import { DateField } from "@/components/glass/date-field";
import { PIGGY_DEPOSIT, defaultValue } from "@/lib/categories";
import type { EntryDictionary } from "@/lib/entry-memory";
import type { PayFormValues } from "@/lib/friend-input";

/** Przelew do znajomego to nie odkładanie. */
const NOT_SAVINGS = new Set([defaultValue(PIGGY_DEPOSIT)]);

/** Mój wydatek z przelewu: kategoria, konto i dzień. Druga osoba tego nie widzi. */
export function OwnExpenseFields({
  values,
  dictionary,
  today,
  disabled,
  onChange,
}: {
  values: PayFormValues;
  dictionary: EntryDictionary;
  today: string;
  disabled: boolean;
  onChange: (patch: Partial<PayFormValues>) => void;
}) {
  return (
    <>
      <CategoryPicker
        categories={dictionary.categories}
        type="wydatek"
        value={values.categoryValue}
        without={NOT_SAVINGS}
        disabled={disabled}
        onChange={(categoryValue) => onChange({ categoryValue })}
      />
      <AccountPicker
        label="Z konta"
        accounts={dictionary.accounts}
        value={values.accountId}
        disabled={disabled}
        onChange={(accountId) => onChange({ accountId })}
      />
      <DateField
        label="Dzień przelewu"
        value={values.date}
        today={today}
        disabled={disabled}
        onChange={(date) => onChange({ date })}
      />
      <p className="text-[13px] text-ink-soft">
        Kategorię, konto i saldo widzisz tylko Ty.
      </p>
    </>
  );
}
