import type { CSSProperties } from "react";

import { Avatar } from "@/components/friends/avatar";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { RetryButton } from "@/components/glass/retry-button";
import { ROW, ROW_ITEM } from "@/components/transactions/row-style";
import { friendTransferHint, friendTransferText } from "@/lib/friend-transfers";
import { signedMoney } from "@/lib/money";
import type { FriendTransfersResult } from "@/lib/server/friend-transfers";
import { cn } from "@/lib/utils";

/** Ostatnie przyjęte przelewy. Kwota ze znakiem mówi, w którą stronę poszły pieniądze. */
export function AcceptedCard({
  index,
  result,
  today,
}: {
  index: number;
  result: FriendTransfersResult;
  today: string;
}) {
  const { error, transfers } = result;
  return (
    <section
      className={cn(SPAN.full, "rise glow-card glass-card rounded-[26px] p-5")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="mb-3.5 text-lg font-semibold tracking-[-0.01em]">Ostatnie rozliczenia</h2>
      {error ? (
        <div role="alert" className="grid justify-items-center gap-3 py-4 text-center">
          <p className="text-[15px]">Nie udało się wczytać rozliczeń.</p>
          <RetryButton />
        </div>
      ) : transfers.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2">
          {transfers.map((transfer) => (
            <li key={transfer.id} className={ROW_ITEM}>
              <div className={ROW}>
                <Avatar name={transfer.friend} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{friendTransferText(transfer)}</span>
                  <span className="block truncate text-[13px] text-ink-soft">
                    {friendTransferHint(transfer, today)}
                  </span>
                </span>
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {signedMoney(transfer.outgoing ? -transfer.amount : transfer.amount)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-[15px] text-ink-soft">
          Przyjęte przelewy i zwroty zobaczysz tutaj.
        </p>
      )}
    </section>
  );
}
