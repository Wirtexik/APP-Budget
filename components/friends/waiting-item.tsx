"use client";

import { useState } from "react";

import { closeTransferAction, withdrawTransferAction } from "@/app/(app)/znajomi/actions";
import { Avatar } from "@/components/friends/avatar";
import { useDecision } from "@/components/friends/use-decision";
import { glassButton } from "@/components/glass/button";
import { ROW, ROW_ITEM } from "@/components/transactions/row-style";
import {
  friendTransferHint,
  friendTransferText,
  type FriendTransfer,
} from "@/lib/friend-transfers";
import { cn } from "@/lib/utils";

/** Mój przelew albo prośba bez odpowiedzi. Cofnięcie przelewu usuwa też mój wpis, więc pyta. */
export function WaitingItem({ transfer, today }: { transfer: FriendTransfer; today: string }) {
  const { busy, decide } = useDecision();
  const [confirming, setConfirming] = useState(false);

  function withdraw() {
    if (transfer.outgoing && !confirming) return setConfirming(true);
    decide((answer) =>
      transfer.outgoing
        ? withdrawTransferAction(transfer.id, answer)
        : closeTransferAction(transfer.id)
    );
  }

  return (
    <li className={ROW_ITEM}>
      <div className={cn(ROW, "flex-wrap")}>
        <Avatar name={transfer.friend} />
        <span className="min-w-40 flex-1 wrap-break-word">
          <span className="block font-medium">{friendTransferText(transfer)}</span>
          <span className="block text-[13px] text-ink-soft">
            {confirming ? "Cofnąć? Twój wpis też zniknie." : friendTransferHint(transfer, today)}
          </span>
        </span>
        {confirming && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(false)}
            className={glassButton({ tone: "quiet" })}
          >
            Zostaw
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={withdraw}
          className={glassButton({ tone: confirming ? "danger" : "quiet" })}
        >
          {confirming ? "Cofnij przelew" : "Cofnij"}
        </button>
      </div>
    </li>
  );
}
