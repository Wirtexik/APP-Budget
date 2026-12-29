"use client";

import { useState } from "react";

import { saveMoveAction } from "@/app/(app)/budzety/actions";
import { deleteTransferAction } from "@/app/(app)/konta/actions";
import { AccountPicker } from "@/components/accounts/account-picker";
import { useSave } from "@/components/accounts/use-save";
import { GoalPicker, type GoalChoice } from "@/components/budgets/goal-picker";
import { AmountField } from "@/components/glass/amount-field";
import { DateField } from "@/components/glass/date-field";
import { SheetForm } from "@/components/glass/sheet-form";
import { findAccount, type Account } from "@/lib/accounts";
import { toGrosze, type Id } from "@/lib/budget";
import type { MoveFormValues } from "@/lib/goal-input";
import { nearestGoal, type SavedGoal } from "@/lib/goals";
import { formatGrosze } from "@/lib/history-query";
import { shortMoney } from "@/lib/money";
import type { Transfer } from "@/lib/transfers";

/** Od czego zaczyna się okno wpłaty. */
export interface MoveStart {
  /** Poprawiana wpłata albo wypłata; null = nowa. */
  move: Transfer | null;
  /** Wybrany cel; bez niego podpowiadamy ten, któremu najmniej brakuje. */
  goalId?: Id;
  out: boolean;
}

function initialValues({ move, goalId, out }: MoveStart, goals: SavedGoal[], today: string): MoveFormValues {
  if (move) {
    return {
      goalId: move.goal?.id ?? null,
      amount: formatGrosze(toGrosze(move.amount)),
      accountId: out ? move.to_account_id : move.from_account_id,
      date: move.date.slice(0, 10),
    };
  }
  return {
    goalId: goalId ?? nearestGoal(goals)?.id ?? goals[0]?.id ?? null,
    amount: "",
    accountId: null,
    date: today,
  };
}

/** Co się stanie z pieniędzmi, jednym zdaniem. */
function explain(goal: SavedGoal | undefined, accountId: Id | null, accounts: Account[], out: boolean) {
  const account = findAccount(accounts, accountId);
  if (!goal || !account) return null;
  if (goal.is_piggy) return `Kwota zniknie z konta ${account.name} i trafi do skarbonki. To nie wydatek.`;
  const place = accounts.find(({ id }) => id === goal.account_id);
  if (!place) return null;
  if (place.id === account.id) {
    return out
      ? `Pieniądze zostaną na koncie ${account.name} i znów będą do wydania.`
      : `Pieniądze zostaną na koncie ${account.name}, tylko będą odłożone. Saldo się nie zmieni.`;
  }
  const route = out ? `${place.name} → ${account.name}` : `${account.name} → ${place.name}`;
  return `Zapisze się transfer ${route}. To nie ${out ? "przychód" : "wydatek"}.`;
}

/** Wpłata na cel albo wypłata z niego: nowa z dowolnego widoku albo poprawka z listy. */
export function MoveSheet({
  start,
  goals,
  accounts,
  today,
  onClose,
  onBusyChange,
}: {
  start: MoveStart;
  /** Trwające cele. */
  goals: SavedGoal[];
  accounts: Account[];
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { move, out } = start;
  const [values, setValues] = useState(() => initialValues(start, goals, today));
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });

  const set = (patch: Partial<MoveFormValues>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };

  const goal = goals.find(({ id }) => id === values.goalId);
  // Skarbonka: wrzucenia poprawia się jak zwykły wpis, a wypłata to jej rozbicie.
  const choices: GoalChoice[] = goals.filter(
    (g) => !(g.is_piggy && (move || out)) && (!out || g.saved > 0 || g.id === values.goalId)
  );
  // Wpłata na cel, który jest już zakończony.
  if (move?.goal && !choices.some(({ id }) => id === move.goal?.id)) choices.push(move.goal);
  const text = explain(goal, values.accountId, accounts, out);

  return (
    <SheetForm
      title={
        move
          ? out
            ? "Edytuj wypłatę"
            : "Edytuj wpłatę"
          : out
            ? "Wypłata z celu"
            : "Wpłata na cel"
      }
      submitLabel={notice?.confirm ? "Zapisz mimo to" : move ? "Zapisz zmiany" : out ? "Wypłać" : "Wpłać"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        move
          ? {
              label: out ? "Usuń wypłatę" : "Usuń wpłatę",
              question: out ? "Usunąć? Pieniądze wrócą do celu." : "Usunąć? Cel zmniejszy się o tę kwotę.",
              onConfirm: () => run((answer) => deleteTransferAction(move.id, answer)),
            }
          : undefined
      }
      onSubmit={() =>
        run((answer) => saveMoveAction(move?.id ?? null, out, values, notice?.confirm === true, answer))
      }
      onClose={onClose}
    >
      <div className="grid gap-2">
        <AmountField
          value={values.amount}
          disabled={busy}
          onChange={(amount) => set({ amount })}
        />
        {out && !move && goal && goal.saved > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => set({ amount: formatGrosze(goal.saved) })}
            className="hit-44 cursor-pointer justify-self-start text-[13px] font-medium underline-offset-4 hover:underline"
          >
            Całość: {shortMoney(goal.saved)}
          </button>
        )}
      </div>
      <GoalPicker
        goals={choices}
        value={values.goalId}
        disabled={busy}
        onChange={(goalId) => set({ goalId })}
      />
      <AccountPicker
        label={out ? "Na konto" : "Z konta"}
        accounts={accounts}
        value={values.accountId}
        disabled={busy}
        onChange={(accountId) => set({ accountId })}
      />
      <DateField
        value={values.date}
        today={today}
        disabled={busy}
        onChange={(date) => set({ date })}
      />
      {text && <p className="text-[13px] text-ink-soft">{text}</p>}
    </SheetForm>
  );
}
