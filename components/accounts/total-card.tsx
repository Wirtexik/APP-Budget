import type { CSSProperties } from "react";

import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { RollingNumber } from "@/components/glass/rolling-number";
import { accountStyle } from "@/lib/account-style";
import { totalBalance, type AccountWithBalance } from "@/lib/accounts";
import { wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Suma widocznych kont i pasek, ile w niej ma każde. Konta na minusie nie mają kawałka. */
export function TotalCard({ index, accounts }: { index: number; accounts: AccountWithBalance[] }) {
  const total = totalBalance(accounts);
  return (
    <section
      data-tone="dark"
      className={cn(
        SPAN.side,
        "rise glow-card glass-accent flex min-h-32 flex-col justify-center rounded-[26px] p-5 text-white @max-[600px]:p-4"
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-sm text-white/80">Masz razem</h2>
      <p className="mt-0.5 mb-3.5 text-[clamp(28px,3.6cqi,42px)] leading-snug font-semibold tracking-[-0.035em] whitespace-nowrap">
        <RollingNumber value={wholeZloty(total)} /> zł
      </p>
      {total > 0 ? (
        <div aria-hidden className="flex h-2.5 gap-[3px]">
          {accounts.map((account, i) => {
            if (account.balance <= 0) return null;
            const { color } = accountStyle(account);
            return (
              <span
                key={account.id}
                className="min-w-1.5 rounded-[5px]"
                style={{
                  flexGrow: account.balance,
                  // Bez własnego koloru: coraz ciemniejsza biel, jak w prototypie.
                  backgroundColor: color?.hex ?? `rgb(255 255 255 / ${Math.max(1 - i * 0.17, 0.2)})`,
                }}
              />
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-white/80">Kliknij konto i wpisz, ile teraz na nim masz.</p>
      )}
    </section>
  );
}
