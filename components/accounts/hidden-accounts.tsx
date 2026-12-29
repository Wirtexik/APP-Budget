"use client";

import { useAccountEditor } from "@/components/accounts/account-editor";
import { AccountIcon } from "@/components/accounts/account-icon";
import { TOUCH_WRAP } from "@/components/glass/grid";
import {
  COMPACT_TEXT,
  PHONE_ICON,
  PHONE_ROW,
  ROW,
  ROW_BUTTON,
  ROW_ITEM,
} from "@/components/transactions/row-style";
import { kindLabel } from "@/lib/accounts";
import type { AccountToAlign } from "@/lib/alignment";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Schowane konta: poza sumą i listami wyboru, ale zawsze do odzyskania. */
export function HiddenAccounts({ accounts }: { accounts: AccountToAlign[] }) {
  const { openAccount } = useAccountEditor();
  return (
    <details className="glass-card rounded-[26px] p-5 @max-[600px]:rounded-[22px] @max-[600px]:p-4">
      <summary className="hit-44 cursor-pointer font-medium">Schowane konta ({accounts.length})</summary>
      <ul className="mt-3.5 grid grid-cols-1 gap-2">
        {accounts.map((account) => (
          <li key={account.id} className={ROW_ITEM}>
            <button
              type="button"
              onClick={() => openAccount(account)}
              className={cn(ROW, ROW_BUTTON, PHONE_ROW)}
            >
              <AccountIcon account={account} className={PHONE_ICON} />
              <span className={COMPACT_TEXT}>
                <span title={account.name} className={cn("block truncate font-medium", TOUCH_WRAP)}>
                  {account.name}
                </span>
                <span className="block text-[13px] text-ink-soft">{kindLabel(account.kind)}</span>
              </span>
              <span className="ml-auto font-semibold whitespace-nowrap tabular-nums">
                {money(account.balance)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
