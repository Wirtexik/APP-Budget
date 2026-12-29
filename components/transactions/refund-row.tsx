"use client";

import { ChevronRight, Undo2 } from "lucide-react";

import { useFriendSheets } from "@/components/friends/friend-provider";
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
  ROW_TEXT,
} from "@/components/transactions/row-style";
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
  compact = false,
}: {
  refund: RefundDetails;
  accounts: Account[];
  /** Dzień, gdy lista nie ma nagłówków dni. */
  when?: string;
  /** Wąska karta: długi tekst w dwóch liniach. */
  compact?: boolean;
}) {
  const { openRefund } = useFriendSheets();
  const account = findAccount(accounts, refund.account_id)?.name;
  const hint = [refund.friend && `od: ${refund.friend}`, when, account].filter(Boolean).join(" · ");

  return (
    <li className={ROW_ITEM}>
      <button
        type="button"
        onClick={() => openRefund(refund)}
        className={cn(ROW, ROW_BUTTON, compact ? COMPACT_ROW : PHONE_ROW)}
      >
        <span
          aria-hidden
          className={cn(
            "grid size-[38px] shrink-0 place-items-center rounded-full bg-white text-ink",
            !compact && PHONE_ICON
          )}
        >
          <Undo2 className="size-[18px]" />
        </span>
        <span className={compact ? COMPACT_TEXT : cn(ROW_TEXT, PHONE_TEXT)}>
          <span
            className={cn(
              "block font-medium",
              compact ? "leading-tight" : cn("truncate", PHONE_NAME)
            )}
          >
            {refundTitle(refund)}
          </span>
          <span
            className={cn(
              "block text-[13px] text-ink-soft",
              compact ? "leading-snug" : cn("truncate", PHONE_DETAILS)
            )}
          >
            {hint}
          </span>
        </span>
        <span className={cn("ml-auto flex items-center gap-3", !compact && PHONE_AMOUNT)}>
          <span className="font-semibold whitespace-nowrap tabular-nums">
            {money(toGrosze(refund.amount))}
          </span>
          <ChevronRight aria-hidden className="-ml-1 size-[18px] shrink-0 text-ink-soft" />
        </span>
      </button>
    </li>
  );
}
