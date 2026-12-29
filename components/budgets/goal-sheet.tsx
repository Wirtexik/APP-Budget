"use client";

import Link from "next/link";
import { Hammer, Minus, Pencil, Plus, ReceiptText, RotateCcw } from "lucide-react";

import { reopenGoalAction } from "@/app/(app)/budzety/actions";
import { useSave } from "@/components/accounts/use-save";
import { useBudgetEditor } from "@/components/budgets/budget-provider";
import type { GoalDetails } from "@/components/budgets/goal-card";
import { glassButton } from "@/components/glass/button";
import { FORM_SHEET_BODY, SheetHeader } from "@/components/glass/sheet-form";
import type { Account } from "@/lib/accounts";
import { toGrosze, type Category } from "@/lib/budget";
import { isSaving } from "@/lib/categories";
import { pastDayLabel } from "@/lib/dashboard";
import { goalDeadline, goalPercent, goalStatus, moveAmount } from "@/lib/goals";
import { EMPTY_QUERY, historyParams } from "@/lib/history-query";
import { money, shortMoney, signedMoney } from "@/lib/money";
import { longDate, piggyBankMeta, type BrokenPiggyBank } from "@/lib/piggy-bank";
import { routeOf, type Transfer } from "@/lib/transfers";
import { cn } from "@/lib/utils";

const ITEM = "rounded-2xl bg-white shadow-[inset_0_0_0_1px_var(--ink-line)]";
const LINE = "flex min-h-11 w-full items-center gap-3 px-3.5 py-2 text-left text-[15px]";

function Line({ title, hint, amount }: { title: string; hint: string; amount: number }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate max-sm:leading-snug max-sm:whitespace-normal wrap-break-word">
        {title}
        {hint && <span className="text-[13px] text-ink-soft"> · {hint}</span>}
      </span>
      <span className="font-medium whitespace-nowrap tabular-nums">{signedMoney(amount)}</span>
    </>
  );
}

/** Wpłaty i wypłaty od najnowszych; kliknięcie otwiera poprawkę. */
function Moves({ details, accounts, today }: { details: GoalDetails; accounts: Account[]; today: string }) {
  const { editMove } = useBudgetEditor();
  const { goal, moves } = details;
  const opening = toGrosze(goal.opening_amount);
  if (moves.length === 0 && opening === 0) {
    return <p className="text-[15px] text-ink-soft">Nie ma jeszcze żadnej wpłaty.</p>;
  }
  const hint = (move: Transfer) =>
    [pastDayLabel(move.date, today), routeOf(move, accounts)].join(" · ");
  return (
    <ul className="grid grid-cols-1 gap-1.5">
      {moves.map((move) => (
        <li key={move.id} className={ITEM}>
          <button
            type="button"
            onClick={() => editMove(move)}
            className={cn(LINE, "cursor-pointer rounded-2xl transition-colors hover:bg-ink/5")}
          >
            <Line
              title={move.goal_out ? "Wypłata" : "Wpłata"}
              hint={hint(move)}
              amount={moveAmount(move)}
            />
          </button>
        </li>
      ))}
      {opening > 0 && (
        <li className={cn(ITEM, LINE)}>
          <Line title="Odłożone na start" hint="" amount={opening} />
        </li>
      )}
    </ul>
  );
}

/** Rozbite wcześniej skarbonki, od najnowszej. */
function BrokenPiggies({ history, today }: { history: BrokenPiggyBank[]; today: string }) {
  if (history.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h3 className="text-[15px] font-medium">Rozbite skarbonki</h3>
      <ul className="grid grid-cols-1 gap-1.5">
        {history.map((piggy) => (
          <li key={piggy.id} className={cn(ITEM, LINE)}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{longDate(piggy.date, today, true)}</span>
              <span className="block truncate text-[13px] text-ink-soft max-sm:leading-snug max-sm:whitespace-normal wrap-break-word">
                {piggyBankMeta(piggy, today, true) ?? "bez wrzuceń"}
              </span>
            </span>
            <span className="font-medium whitespace-nowrap tabular-nums">
              {money(toGrosze(piggy.amount))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Szczegóły celu: ile jest, wpłaty, wypłaty i historia. */
export function GoalSheet({
  details,
  accounts,
  categories,
  today,
  onClose,
  onBusyChange,
}: {
  details: GoalDetails;
  accounts: Account[];
  categories: Category[];
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { openMove, editGoal, openPayout } = useBudgetEditor();
  const { busy, notice, run } = useSave({ onBusyChange, onDone: onClose });
  const { goal, piggy } = details;
  const closed = goal.closed_on !== null;
  const percent = goalPercent(goal);
  const place = accounts.find(({ id }) => id === goal.account_id);
  const facts = closed
    ? [`zakończony ${pastDayLabel(goal.closed_on ?? today, today)}`]
    : [
        goal.target !== null && `z ${shortMoney(toGrosze(goal.target))}`,
        goalStatus(goal),
        goalDeadline(goal, today),
        piggy && (piggyBankMeta(piggy.current, today) ?? "pusta"),
      ].filter(Boolean);
  const piggyEntries = historyParams({
    ...EMPTY_QUERY,
    categoryIds: categories.filter(isSaving).map(({ id }) => id),
  });

  return (
    <div className={FORM_SHEET_BODY}>
      <SheetHeader title={goal.name} busy={busy} onClose={onClose} />

      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-5 pt-1 pb-6 sm:px-7">
        <div className="grid gap-2">
          <p
            data-autofocus
            data-bare
            tabIndex={-1}
            className="text-[36px] leading-tight font-semibold tracking-[-0.04em] tabular-nums"
          >
            {money(goal.saved)}
          </p>
          {percent !== null && !closed && (
            <span aria-hidden className="block h-2.5 overflow-hidden rounded-[6px] bg-ink/12">
              <span
                className={cn(
                  "fill block h-full rounded-[6px]",
                  percent >= 100 ? "bg-positive" : "bg-ink"
                )}
                style={{ width: `${Math.min(percent, 100)}%` }}
              />
            </span>
          )}
          <p className="text-[15px] text-ink-soft">{facts.join(" · ")}</p>
          {place && !closed && (
            <p className="text-[15px] text-ink-soft">Pieniądze leżą na koncie {place.name}.</p>
          )}
        </div>

        {!closed && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openMove({ goalId: goal.id })} className={glassButton()}>
              <Plus aria-hidden />
              {goal.is_piggy ? "Wrzuć" : "Wpłać"}
            </button>
            <button
              type="button"
              disabled={goal.saved <= 0}
              onClick={() =>
                goal.is_piggy ? openPayout(goal) : openMove({ goalId: goal.id, out: true })
              }
              className={glassButton({ tone: "quiet" })}
            >
              {goal.is_piggy ? <Hammer aria-hidden /> : <Minus aria-hidden />}
              {goal.is_piggy ? "Rozbij skarbonkę" : "Wypłać"}
            </button>
            {goal.is_piggy && (
              <Link
                href={`/transakcje?${piggyEntries}`}
                onClick={onClose}
                className={glassButton({ tone: "quiet" })}
              >
                <ReceiptText aria-hidden />
                Pokaż wpisy
              </Link>
            )}
          </div>
        )}

        {goal.is_piggy ? (
          <BrokenPiggies history={piggy?.history ?? []} today={today} />
        ) : (
          <section className="grid gap-2">
            <h3 className="text-[15px] font-medium">Historia</h3>
            <Moves details={details} accounts={accounts} today={today} />
          </section>
        )}
        {notice && (
          <p role="alert" className="text-[15px] font-medium text-danger">
            {notice.text}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap justify-end gap-2 border-t border-ink-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7">
        {closed ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => reopenGoalAction(goal.id))}
            className={glassButton({ tone: "quiet" })}
          >
            <RotateCcw aria-hidden />
            {busy ? "Zapisywanie…" : "Wznów cel"}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => editGoal(details)}
              className={glassButton({ tone: "quiet", className: "sm:mr-auto" })}
            >
              <Pencil aria-hidden />
              {goal.is_piggy ? "Kwota i termin" : "Edytuj"}
            </button>
            {!goal.is_piggy && (
              <button
                type="button"
                onClick={() => openPayout(goal)}
                className={glassButton({ tone: "quiet" })}
              >
                Zakończ cel
              </button>
            )}
          </>
        )}
      </footer>
    </div>
  );
}
