"use client";

import { useCalendarNav } from "@/components/calendar/calendar-nav";
import { useDictionary } from "@/components/entry/dictionary-provider";
import { PillSelect } from "@/components/glass/pill-select";
import { accountChoices } from "@/lib/accounts";

/** Kalendarz jednego konta albo wszystkich. */
export function AccountFilter() {
  const { accountId, show } = useCalendarNav();
  const { dictionary } = useDictionary();
  return (
    <PillSelect
      aria-label="Konto"
      className="w-48 @max-[600px]:w-full"
      value={accountId ?? ""}
      onChange={(e) => show({ accountId: e.target.value || null })}
    >
      <option value="">Wszystkie konta</option>
      {accountChoices(dictionary?.accounts ?? [], accountId).map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </PillSelect>
  );
}
