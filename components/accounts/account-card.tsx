"use client";

import type { CSSProperties } from "react";

import { useAccountEditor } from "@/components/accounts/account-editor";
import { AccountIcon } from "@/components/accounts/account-icon";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { RollingNumber } from "@/components/glass/rolling-number";
import { kindLabel } from "@/lib/accounts";
import type { AccountToAlign } from "@/lib/alignment";
import { money, shortMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Konto z saldem; kliknięcie otwiera wyrównanie salda i edycję. */
export function AccountCard({
  index,
  account,
  reserved,
}: {
  index: number;
  account: AccountToAlign;
  /** Ile z tych pieniędzy jest odłożone na cele, w groszach. */
  reserved: number;
}) {
  const { openAccount } = useAccountEditor();
  const missing = reserved - account.balance;
  return (
    <button
      type="button"
      onClick={() => openAccount(account)}
      className={cn(
        SPAN.third,
        "rise glow-card glass-card flex min-h-24 cursor-pointer items-center gap-[13px] rounded-[26px] p-5 text-left transition-transform duration-[450ms] ease-spring hover:-translate-y-1"
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <AccountIcon account={account} />
      <span className="min-w-0 flex-1">
        <span title={account.name} className="block truncate font-medium">
          {account.name}
        </span>
        <span className="block truncate text-sm text-ink-soft">{kindLabel(account.kind)}</span>
        {reserved > 0 &&
          (missing > 0 ? (
            <span className="block truncate text-sm font-medium text-danger">
              na cele brakuje {shortMoney(missing)}
            </span>
          ) : (
            <span className="block truncate text-sm text-ink-soft">
              odłożone {shortMoney(reserved)}
            </span>
          ))}
        {/* Saldo sprzed ukrytej chwili: po jednym wyrównaniu aplikacja przestaje pytać. */}
        {account.opening_at === null && (
          <span className="block truncate text-sm font-medium">do wyrównania</span>
        )}
      </span>
      <span
        className={cn(
          "text-[19px] font-semibold tracking-[-0.02em] whitespace-nowrap",
          account.balance < 0 && "text-danger"
        )}
      >
        <RollingNumber value={money(account.balance)} />
      </span>
    </button>
  );
}
