import { Avatar } from "@/components/friends/avatar";
import {
  friendTransferHint,
  friendTransferText,
  type FriendTransfer,
} from "@/lib/friend-transfers";

/** O jaki przelew albo prośbę chodzi, na górze okna z decyzją. */
export function TransferSummary({ transfer, today }: { transfer: FriendTransfer; today: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-[inset_0_0_0_1px_var(--ink-line)]">
      <Avatar name={transfer.friend} />
      <div className="min-w-0 flex-1 wrap-break-word">
        <p className="font-medium">{friendTransferText(transfer)}</p>
        <p className="text-[13px] text-ink-soft">{friendTransferHint(transfer, today)}</p>
      </div>
    </div>
  );
}
