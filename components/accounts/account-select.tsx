"use client";

import { SelectField } from "@/components/glass/field";
import { accountChoices, type Account } from "@/lib/accounts";
import type { Id } from "@/lib/budget";

/** Strona transferu: „Z konta” albo „Na konto”. */
export function AccountSelect({
  label,
  accounts,
  value,
  disabled,
  className,
  onChange,
}: {
  label: string;
  accounts: Account[];
  value: Id;
  disabled: boolean;
  className?: string;
  onChange: (id: Id) => void;
}) {
  return (
    <SelectField
      label={label}
      className={className}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {accountChoices(accounts, value).map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </SelectField>
  );
}
