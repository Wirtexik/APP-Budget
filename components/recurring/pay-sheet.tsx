"use client";

import { useState } from "react";

import { payRuleAction } from "@/app/(app)/stale/actions";
import { AccountPicker } from "@/components/accounts/account-picker";
import { useSave } from "@/components/accounts/use-save";
import { useEntryEditor } from "@/components/entry/entry-provider";
import { AmountField } from "@/components/glass/amount-field";
import { glassButton } from "@/components/glass/button";
import { DateField } from "@/components/glass/date-field";
import { SheetForm } from "@/components/glass/sheet-form";
import type { Account } from "@/lib/accounts";
import { toGrosze, type Entry } from "@/lib/budget";
import { formatGrosze } from "@/lib/history-query";
import { longDate } from "@/lib/piggy-bank";
import type { PayFormValues } from "@/lib/recurring-input";
import { likelySame, type NamedRule } from "@/lib/recurring-plan";

/** Najbliższy termin zapłacony wcześniej: prawdziwy dzień, a w razie potrzeby inna kwota. */
export function PaySheet({
  view: { rule, category, title },
  last,
  accounts,
  today,
  onClose,
  onBusyChange,
}: {
  view: NamedRule;
  /** Ostatni wpis z tej płatności. */
  last: Entry | undefined;
  accounts: Account[];
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const term = rule.next_run_date?.slice(0, 10) ?? today;
  const [values, setValues] = useState<PayFormValues>({
    amount: formatGrosze(toGrosze(rule.amount)),
    accountId: rule.account_id,
    date: today,
    term,
  });
  const { openEdit } = useEntryEditor();
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });
  const income = category?.type === "przychod";
  const same = likelySame(last, term, values.date);

  const set = (patch: Partial<PayFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  return (
    <SheetForm
      title={`${income ? "Wpłynęło" : "Zapłacone"}: ${title}`}
      submitLabel="Zapisz wpis"
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={() => run((answer) => payRuleAction(rule.id, values, answer))}
      onClose={onClose}
    >
      <AmountField
        value={values.amount}
        disabled={busy}
        onChange={(amount) => set({ amount })}
      />
      <div className="grid gap-2">
        <DateField
          label={income ? "Kiedy wpłynęło" : "Kiedy zapłacono"}
          value={values.date}
          today={today}
          disabled={busy}
          onChange={(date) => set({ date })}
        />
        <p className="text-[13px] text-ink-soft">
          Zapis odhaczy termin {longDate(term, today)}: tego dnia drugi wpis już nie powstanie.
          {values.date > today && " Ten wpis poczeka do wybranego dnia w zaplanowanych."}
        </p>
      </div>
      {same && (
        <div className="grid justify-items-start gap-3 rounded-2xl bg-ink/5 px-4 py-3.5 text-[15px]">
          <p>
            Wpis z {longDate(same.date, today)} już jest. Jeśli chodzi o tę samą płatność, zmień
            w nim dzień, zamiast dodawać drugi.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              openEdit(same);
            }}
            className={glassButton({ tone: "quiet" })}
          >
            Zmień tamten wpis
          </button>
        </div>
      )}
      <AccountPicker
        accounts={accounts}
        value={values.accountId}
        disabled={busy}
        onChange={(accountId) => set({ accountId })}
      />
    </SheetForm>
  );
}
