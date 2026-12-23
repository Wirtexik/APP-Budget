"use client";

import { ArrowLeftRight, Pencil } from "lucide-react";

import { useTransferEditor } from "@/components/accounts/transfer-provider";
import { ROW, ROW_BUTTON, ROW_ITEM, ROW_PENCIL } from "@/components/transactions/row-style";
import type { Account } from "@/lib/accounts";
import { toGrosze } from "@/lib/budget";
import { money } from "@/lib/money";
import { transferTitle, type Transfer } from "@/lib/transfers";
import { cn } from "@/lib/utils";

/**
 * Transfer na liście; kliknięcie otwiera edycję. Kwota jest bez znaku, bo to ani
 * wydatek, ani przychód.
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
  const hint = ["Transfer", when, transfer.description].filter(Boolean).join(" · ");

  return (
    <li className={ROW_ITEM}>
      <button
        type="button"
        onClick={() => editTransfer(transfer)}
        className={cn("group", ROW, ROW_BUTTON)}
      >
        <span
          aria-hidden
          className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white text-ink"
        >
          <ArrowLeftRight className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-medium", compact ? "leading-tight text-balance" : "truncate")}>
            {transferTitle(transfer, accounts)}
          </span>
          <span className="block truncate text-[13px] text-ink-soft">{hint}</span>
        </span>
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {money(toGrosze(transfer.amount))}
        </span>
        <span className={compact ? "sr-only" : "-ml-1 grid size-[18px] place-items-center"}>
          <Pencil aria-hidden className={ROW_PENCIL} />
          <span className="sr-only">Edytuj</span>
        </span>
      </button>
    </li>
  );
}
