import { GlowArea } from "@/components/glass/glow";
import { GRID } from "@/components/glass/grid";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { HintsCard } from "@/components/recurring/hints-card";
import { RulesCard } from "@/components/recurring/rules-card";
import { SoonCard } from "@/components/recurring/soon-card";
import { StartCard } from "@/components/recurring/start-card";
import { YearlyCard } from "@/components/recurring/yearly-card";
import { paymentHorizon, upcomingPayments } from "@/lib/dashboard";
import { groupRules } from "@/lib/recurring-plan";
import { loadAccounts } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { loadHints, loadLastEntries, loadRules } from "@/lib/server/recurring";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

export default async function RecurringPage() {
  const session = await requireSession();
  const today = warsawToday();
  const [known, { accounts }, { error, rules, occurrences }, hints, lastEntries] = await Promise.all([
    loadCategories(session),
    loadAccounts(session),
    loadRules(session, today),
    loadHints(session, today),
    loadLastEntries(session, today),
  ]);
  const failure = known.error ?? error;
  if (failure) {
    return (
      <Notice alert title="Nie udało się wczytać stałych płatności" action={<RetryButton />}>
        {failure}
      </Notice>
    );
  }

  const byId = new Map(known.categories.map((c) => [c.id, c]));
  const groups = groupRules(rules, occurrences, byId, today);
  const until = paymentHorizon(today);
  const soon = upcomingPayments(
    occurrences.filter(({ occurs_on }) => occurs_on <= until),
    [],
    byId,
    today
  );

  return (
    <GlowArea className={GRID}>
      {groups.payments.length > 0 ? (
        <YearlyCard index={1} payments={groups.payments} />
      ) : (
        <StartCard index={1} wide={rules.length === 0} />
      )}
      {rules.length > 0 && <SoonCard index={2} payments={soon} today={today} />}
      {hints.length > 0 && <HintsCard index={3} hints={hints} />}
      {rules.length > 0 && (
        <RulesCard
          index={4}
          groups={groups}
          lastEntries={lastEntries}
          accounts={accounts}
          today={today}
        />
      )}
    </GlowArea>
  );
}
