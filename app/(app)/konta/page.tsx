import { AccountCard } from "@/components/accounts/account-card";
import { HiddenAccounts } from "@/components/accounts/hidden-accounts";
import { RecentTransfers } from "@/components/accounts/recent-transfers";
import { TotalCard } from "@/components/accounts/total-card";
import { TransferCard } from "@/components/accounts/transfer-card";
import { GlowArea } from "@/components/glass/glow";
import { GRID, SPAN } from "@/components/glass/grid";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { visibleAccounts } from "@/lib/accounts";
import { reservedOn } from "@/lib/goals";
import { loadAccountsToAlign } from "@/lib/server/alignment";
import { loadGoals } from "@/lib/server/goals";
import { requireSession } from "@/lib/server/session";
import { loadTransfers } from "@/lib/server/transfers";
import { warsawToday } from "@/lib/today";

const RECENT_TRANSFERS = 4;

export default async function AccountsPage() {
  const session = await requireSession();
  const today = warsawToday();
  const [{ error, accounts }, recent, { goals }] = await Promise.all([
    loadAccountsToAlign(session, today),
    loadTransfers(session, {}, RECENT_TRANSFERS),
    loadGoals(session, today),
  ]);
  if (error) {
    return (
      <Notice alert title="Nie udało się wczytać kont" action={<RetryButton />}>
        {error}
      </Notice>
    );
  }

  const visible = visibleAccounts(accounts);
  const hidden = accounts.filter((account) => account.is_hidden);

  return (
    <GlowArea className={GRID}>
      <TotalCard index={1} accounts={visible} />
      {visible.map((account, i) => (
        <AccountCard
          key={account.id}
          index={i + 2}
          account={account}
          reserved={reservedOn(goals, account.id)}
        />
      ))}
      <TransferCard index={visible.length + 2} accounts={accounts} today={today} />
      <RecentTransfers
        index={visible.length + 3}
        result={recent}
        accounts={accounts}
        today={today}
      />
      {hidden.length > 0 && (
        <div className={SPAN.full}>
          <HiddenAccounts accounts={hidden} />
        </div>
      )}
    </GlowArea>
  );
}
