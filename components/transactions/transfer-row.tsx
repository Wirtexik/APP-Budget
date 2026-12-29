"use client";

import { ArrowLeftRight, Pencil } from "lucide-react";

import { useTransferEditor } from "@/components/accounts/transfer-provider";
import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { GoalIcon } from "@/components/budgets/goal-icon";
import {
  COMPACT_ROW,
  COMPACT_TEXT,
  PHONE_AMOUNT,
  PHONE_DETAILS,
  PHONE_ICON,
  PHONE_NAME,
  PHONE_ROW,
  PHONE_TEXT,
  ROW,
  ROW_BUTTON,
  ROW_ITEM,
  ROW_PENCIL,
  ROW_TEXT,
} from "@/components/transactions/row-style";
import type { Account } from "@/lib/accounts";
import { toGrosze } from "@/lib/budget";
import { money } from "@/lib/money";
import { routeOf, transferTitle, type Transfer } from "@/lib/transfers";
import { cn } from "@/lib/utils";

/**
 * Transfer albo wpłata na cel na liście; kliknięcie otwiera edycję. Kwota jest bez znaku,
 * bo to ani wydatek, ani przychód.
 */
export function TransferRow({
  transfer,
  accounts,
  when,
  compact = false,
}: {
  transfer: Transfer;
  accounts: Account[];
  /** Dzień, gdy lista nie ma nagłówków dni. */
  when?: string;
  /** Wąska karta: nazwy kont w dwóch liniach zamiast wielokropka. */
  compact?: boolean;
}) {
  const { editTransfer } = useTransferEditor();
  const { editMove } = useBudgetEditor();
  const { goal } = transfer;
  // Trasa bywa długa, więc w wąskiej karcie nie może uciąć daty.
  const hint = (goal ? [when, routeOf(transfer, accounts)] : ["Transfer", when])
    .concat(transfer.description ?? [])
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={ROW_ITEM}>
      <button
        type="button"
        onClick={() => (goal ? editMove(transfer) : editTransfer(transfer))}
        className={cn("group", ROW, ROW_BUTTON, compact ? COMPACT_ROW : PHONE_ROW)}
      >
        <span
          aria-hidden
          className={cn(
            "grid size-[38px] shrink-0 place-items-center rounded-full bg-white text-ink [&_svg]:size-[18px]",
            !compact && PHONE_ICON
          )}
        >
          {goal ? <GoalIcon goal={goal} /> : <ArrowLeftRight />}
        </span>
        <span className={compact ? COMPACT_TEXT : cn(ROW_TEXT, PHONE_TEXT)}>
          <span
            className={cn(
              "block font-medium",
              compact ? "leading-tight text-balance" : cn("truncate", PHONE_NAME)
            )}
          >
            {transferTitle(transfer, accounts)}
          </span>
          {/* W telefonie opis się łamie: jest na niego miejsce, a kwota zostaje z prawej. */}
          <span
            className={cn(
              "block truncate text-[13px] text-ink-soft",
              compact ? "@max-[600px]:leading-snug @max-[600px]:whitespace-normal" : PHONE_DETAILS
            )}
          >
            {hint}
          </span>
        </span>
        <span
          className={cn(
            "ml-auto font-semibold whitespace-nowrap tabular-nums",
            !compact && PHONE_AMOUNT
          )}
        >
          {money(toGrosze(transfer.amount))}
        </span>
        <span className={compact ? "sr-only" : "-ml-1 grid size-[18px] place-items-center @max-[600px]:sr-only"}>
          <Pencil aria-hidden className={ROW_PENCIL} />
          <span className="sr-only">Edytuj</span>
        </span>
      </button>
    </li>
  );
}
