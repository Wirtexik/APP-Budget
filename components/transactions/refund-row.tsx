"use client";

import { ChevronRight, Undo2 } from "lucide-react";

import { useFriendSheets } from "@/components/friends/friend-provider";
import { ROW, ROW_BUTTON, ROW_ITEM } from "@/components/transactions/row-style";
import { findAccount, type Account } from "@/lib/accounts";
import { toGrosze } from "@/lib/budget";
import { money } from "@/lib/money";
import { refundTitle, type RefundDetails } from "@/lib/refunds";
import { cn } from "@/lib/utils";

/**
 * Przyjęty zwrot na liście; kliknięcie pokazuje szczegóły i cofnięcie. Kwota jest bez
 * znaku, bo zwrot nie jest przychodem, tylko obniżył już swój wydatek.
 */
export function RefundRow({
  refund,
  accounts,
  when,
}: {
  refund: RefundDetails;
  accounts: Account[];
  /** Dzień, gdy lista nie ma nagłówków dni. */
  when?: string;
}) {
  const { openRefund } = useFriendSheets();
  const account = findAccount(accounts, refund.account_id)?.name;
  const hint = [refund.friend && `od: ${refund.friend}`, when, account].filter(Boolean).join(" · ");

  return (
    <li className={ROW_ITEM}>
      <button type="button" onClick={() => openRefund(refund)} className={cn(ROW, ROW_BUTTON)}>
        <span
          aria-hidden
          className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white text-ink"
        >
          <Undo2 className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{refundTitle(refund)}</span>
          <span className="block truncate text-[13px] text-ink-soft">{hint}</span>
        </span>
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {money(toGrosze(refund.amount))}
        </span>
        <ChevronRight aria-hidden className="-ml-1 size-[18px] shrink-0 text-ink-soft" />
      </button>
    </li>
  );
}
