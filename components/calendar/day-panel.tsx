"use client";

import { Plus } from "lucide-react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import { glassButton } from "@/components/glass/button";
import { DayHeading } from "@/components/glass/day-heading";
import { TermRow } from "@/components/recurring/term-row";
import { EntryRow } from "@/components/transactions/entry-row";
import { RefundRow } from "@/components/transactions/refund-row";
import { TransferRow } from "@/components/transactions/transfer-row";
import type { Account } from "@/lib/accounts";
import { categoryOf, type Category, type Entry, type Id } from "@/lib/budget";
import {
  balanceLabel,
  canMove,
  isTermRow,
  type CalendarDay,
  type CalendarRow,
} from "@/lib/calendar";
import { isRefundRow, isTransferRow } from "@/lib/history-rows";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Wybrany dzień: saldo i wszystko, co się wtedy wydarzyło albo jest zaplanowane. */
export function DayPanel({
  day: { date, balance, rows },
  today,
  categoryById,
  accounts,
  account,
  lastEntries,
}: {
  day: CalendarDay;
  today: string;
  categoryById: Map<Id, Category>;
  accounts: Account[];
  account: Account | null;
  lastEntries: Map<Id, Entry>;
}) {
  const { openNew } = useEntryEditor();

  function show(row: CalendarRow) {
    if (isTermRow(row)) {
      return <TermRow key={row.key} row={row} last={lastEntries.get(row.term.rule.id)} />;
    }
    if (isTransferRow(row)) {
      return <TransferRow key={row.key} transfer={row.transfer} accounts={accounts} compact />;
    }
    if (isRefundRow(row)) {
      return <RefundRow key={row.key} refund={row.refund} accounts={accounts} compact />;
    }
    return (
      <EntryRow
        key={row.key}
        group={row}
        category={categoryOf(row.entries[0], categoryById)}
        accounts={accounts}
        compact
        moveKey={canMove(row, categoryById) ? row.key : undefined}
      />
    );
  }

  return (
    <div className="grid gap-3.5">
      <DayHeading date={date} />
      {balance === null ? (
        <p className="text-sm text-ink-soft">Salda z tego dnia aplikacja nie zna.</p>
      ) : (
        <div className="@max-[600px]:flex @max-[600px]:flex-wrap @max-[600px]:items-baseline @max-[600px]:justify-between @max-[600px]:gap-x-3">
          <p className="text-sm text-ink-soft">{balanceLabel(date, today)}</p>
          <p
            className={cn(
              "text-[27px] leading-tight font-semibold tracking-[-0.03em] whitespace-nowrap @max-[600px]:text-xl",
              balance < 0 && "text-danger"
            )}
          >
            {money(balance)}
          </p>
        </div>
      )}
      {rows.length > 0 ? (
        // Panel jest wąski: mniej powietrza na brzegach wiersza, więcej miejsca na nazwę.
        <ul className="grid grid-cols-1 gap-2 select-none [&>li>button]:gap-x-2.5 [&>li>button]:gap-y-0.5 [&>li>button]:px-[11px] [&>li>button]:py-2">
          {rows.map(show)}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">Tego dnia nic nie ma.</p>
      )}
      <button
        type="button"
        onClick={() => openNew({ date, accountId: account?.id ?? null })}
        className={glassButton({ tone: "light" })}
      >
        <Plus aria-hidden />
        Dodaj wpis tego dnia
      </button>
    </div>
  );
}
