"use client";

import { useState } from "react";

import { payoutAction } from "@/app/(app)/budzety/actions";
import { AccountPicker } from "@/components/accounts/account-picker";
import { useSave } from "@/components/accounts/use-save";
import { DateField } from "@/components/glass/date-field";
import { SheetForm } from "@/components/glass/sheet-form";
import type { Account } from "@/lib/accounts";
import type { Id } from "@/lib/budget";
import type { SavedGoal } from "@/lib/goals";
import { money } from "@/lib/money";

/** Koniec celu albo rozbicie skarbonki: cała zawartość wraca na wybrane konto. */
export function PayoutSheet({
  goal,
  accounts,
  today,
  onClose,
  onBusyChange,
}: {
  goal: SavedGoal;
  accounts: Account[];
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [accountId, setAccountId] = useState<Id | null>(null);
  const [date, setDate] = useState(today);
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });
  const { is_piggy: piggy, saved } = goal;
  const label = piggy ? "Rozbij skarbonkę" : "Zakończ cel";

  return (
    <SheetForm
      title={piggy ? label : `${label} ${goal.name}`}
      submitLabel={notice?.confirm ? "Zapisz mimo to" : label}
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={() =>
        run((answer) =>
          payoutAction(
            piggy ? null : goal.id,
            { amount: saved, accountId, date },
            notice?.confirm === true,
            answer
          )
        )
      }
      onClose={onClose}
    >
      {saved > 0 ? (
        <>
          <p
            data-autofocus
            data-bare
            tabIndex={-1}
            className="text-[36px] leading-tight font-semibold tracking-[-0.04em] tabular-nums"
          >
            {money(saved)}
          </p>
          <AccountPicker
            label="Na które konto to wraca?"
            accounts={accounts}
            value={accountId}
            disabled={busy}
            onChange={(id) => {
              clearNotice();
              setAccountId(id);
            }}
          />
          {!piggy && (
            <DateField
              value={date}
              today={today}
              disabled={busy}
              onChange={(next) => {
                clearNotice();
                setDate(next);
              }}
            />
          )}
          <p className="text-[13px] text-ink-soft">
            To nie przychód, tylko Twoje odłożone pieniądze, znów do wydania. Zakup dodaj potem jak
            zwykły wydatek.{" "}
            {piggy
              ? "Skarbonka zacznie od zera, a ta zostanie w historii."
              : "Cel przejdzie do zakończonych i zawsze możesz go wznowić."}
          </p>
        </>
      ) : (
        <p className="text-[15px]">
          W tym celu nic nie ma, więc nie trzeba nic wypłacać. Przejdzie do zakończonych i zawsze
          możesz go wznowić.
        </p>
      )}
    </SheetForm>
  );
}
