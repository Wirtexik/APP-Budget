"use client";

import { useAccountEditor } from "@/components/accounts/account-editor";
import { AccountIcon } from "@/components/accounts/account-icon";
import { ROW, ROW_BUTTON, ROW_ITEM } from "@/components/transactions/row-style";
import { kindLabel } from "@/lib/accounts";
import type { AccountToAlign } from "@/lib/alignment";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Schowane konta: poza sumą i listami wyboru, ale zawsze do odzyskania. */
export function HiddenAccounts({ accounts }: { accounts: AccountToAlign[] }) {
  const { openAccount } = useAccountEditor();
  return (
    <details className="glass-card rounded-[26px] p-5">
      <summary className="cursor-pointer font-medium">Schowane konta ({accounts.length})</summary>
      <ul className="mt-3.5 grid grid-cols-1 gap-2">
        {accounts.map((account) => (
          <li key={account.id} className={ROW_ITEM}>
            <button
              type="button"
              onClick={() => openAccount(account)}
              className={cn(ROW, ROW_BUTTON)}
            >
              <AccountIcon account={account} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{account.name}</span>
                <span className="block text-[13px] text-ink-soft">{kindLabel(account.kind)}</span>
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {money(account.balance)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
