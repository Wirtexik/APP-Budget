import type { CSSProperties } from "react";
import Link from "next/link";

import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { RetryButton } from "@/components/glass/retry-button";
import { TransferRow } from "@/components/transactions/transfer-row";
import type { Account } from "@/lib/accounts";
import { EMPTY_QUERY, historyParams, onlyTransfers } from "@/lib/history-query";
import type { TransfersResult } from "@/lib/server/transfers";
import { cn } from "@/lib/utils";

const ALL = `/transakcje?${historyParams(onlyTransfers(EMPTY_QUERY))}`;

/** „22.12”, a z innego roku „22.12.2025”. */
function shortDay(date: string, today: string) {
  const [year, month, day] = date.slice(0, 10).split("-");
  return year === today.slice(0, 4) ? `${day}.${month}` : `${day}.${month}.${year}`;
}

/** Kilka ostatnich transferów; kliknięcie otwiera edycję. */
export function RecentTransfers({
  index,
  result,
  accounts,
  today,
}: {
  index: number;
  result: TransfersResult;
  accounts: Account[];
  today: string;
}) {
  const { error, transfers } = result;
  return (
    <section
      className={cn(SPAN.side, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <header className="mb-3.5 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">Ostatnie transfery</h2>
        {transfers.length > 0 && (
          <Link href={ALL} className="hit-44 text-sm font-medium underline-offset-4 hover:underline">
            Wszystkie
          </Link>
        )}
      </header>
      {error ? (
        <div role="alert" className="grid justify-items-center gap-3 py-4 text-center">
          <p className="text-[15px]">Nie udało się wczytać transferów.</p>
          <RetryButton />
        </div>
      ) : transfers.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2">
          {transfers.map((transfer) => (
            <TransferRow
              key={transfer.id}
              compact
              transfer={transfer}
              accounts={accounts}
              when={shortDay(transfer.date, today)}
            />
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-[15px] text-balance text-ink-soft">
          Gdy przelejesz pieniądze między kontami, zobaczysz to tutaj.
        </p>
      )}
    </section>
  );
}
