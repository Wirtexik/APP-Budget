import { cookies } from "next/headers";
import { PiggyBank, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { CategoryDonut } from "@/components/dashboard/category-donut";
import { GRID, SPAN } from "@/components/glass/grid";
import { HeroCard } from "@/components/dashboard/hero-card";
import { expenseSatellite, limitSatellite } from "@/components/dashboard/orbit";
import { MonthsChart } from "@/components/dashboard/months-chart";
import { QuickTiles } from "@/components/dashboard/quick-tiles";
import { RecentEntries } from "@/components/dashboard/recent-entries";
import { FailedTile, StatTile } from "@/components/dashboard/stat-tile";
import { WeekCard } from "@/components/dashboard/week-card";
import { GlowArea } from "@/components/glass/glow";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import {
  pluralAccounts,
  totalBalance,
  totalChanges,
  totalsOn,
  visibleAccounts,
} from "@/lib/accounts";
import { formatDate, type Id } from "@/lib/budget";
import { OTHER_COLOR, chartColors } from "@/lib/chart-colors";
import {
  changePercent,
  comparisonDay,
  expenseSlices,
  expensesByCategory,
  flowUntil,
  monthAndYear,
  monthEnds,
  monthFlows,
  monthGenitive,
  monthName,
  monthOutlook,
} from "@/lib/dashboard";
import { goalMissing, monthSavings, nearestGoal, openGoals, pluralGoals } from "@/lib/goals";
import { EMPTY_QUERY, historyParams, periodPresets } from "@/lib/history-query";
import { limitPlan, limitStatuses, mostUsed } from "@/lib/limits";
import { shortMoney, wholeZloty } from "@/lib/money";
import { loadFlows, loadPayments, loadRecent, loadTotal } from "@/lib/server/dashboard";
import { loadCategories } from "@/lib/server/categories";
import { loadGoals } from "@/lib/server/goals";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";
import { MERGE_COOKIE, isMerging } from "@/lib/ui-cookies";
import { cn } from "@/lib/utils";

/** Ile kategorii mieści się wokół pierścienia. */
const SATELLITES = 6;
/** Z ilu ostatnich miesięcy jest linia trendu na kaflach. */
const TREND_MONTHS = 7;

export default async function DashboardPage() {
  const [session, store] = await Promise.all([requireSession(), cookies()]);
  const today = warsawToday();
  const merge = isMerging(store.get(MERGE_COOKIE)?.value);

  const [known, flows, upcoming, recent, money, saved] = await Promise.all([
    loadCategories(session),
    loadFlows(session, today),
    loadPayments(session, today),
    loadRecent(session, today, merge),
    loadTotal(session, today),
    loadGoals(session, today),
  ]);
  const { rows } = flows;
  const error = known.error ?? flows.error ?? saved.error;
  const byId = new Map(known.categories.map((c) => [c.id, c]));

  const until = comparisonDay(today);
  const before = flowUntil(rows, byId, until);
  const now = flowUntil(rows, byId, today);
  const months = monthFlows(rows, byId, today);
  const trend = months.slice(-TREND_MONTHS);

  const days = [until, ...monthEnds(today, TREND_MONTHS)];
  const total = totalBalance(money.accounts);
  const accountCount = visibleAccounts(money.accounts).length;
  const [totalBefore, ...totalTrend] = totalsOn(
    days,
    total,
    totalChanges(rows, money.transfers, money.refunds, byId, money.accounts)
  );

  const goals = openGoals(saved.goals);
  const nearest = nearestGoal(goals);
  const putAside = goals.reduce((sum, goal) => sum + goal.saved, 0);
  const [putAsideBefore, ...putAsideTrend] = totalsOn(days, putAside, saved.changes);
  const savings = monthSavings(saved.changes, today);

  const [thisMonth] = periodPresets(today);
  const expensesHref = (categoryIds: Id[]) =>
    `/transakcje?${historyParams({
      ...EMPTY_QUERY,
      type: "wydatek",
      categoryIds,
      from: thisMonth.from,
      to: thisMonth.to,
    })}`;

  const expenses = expensesByCategory(rows, byId, today);
  const slices = expenseSlices(expenses);
  const colors = chartColors(slices.flatMap(({ category }) => category ?? []));

  const limits = limitStatuses(known.categories, rows, upcoming.payments, savings.paidIn, today);
  const outlook = monthOutlook(now, upcoming.payments, today, {
    ...limitPlan(limits),
    saved: savings.net,
  });

  // „do 23.11: 4 120 zł” – kwota, z którą porównuje procent na kaflu.
  const note = (amount: number) => `do ${formatDate(until).slice(0, 5)}: ${wholeZloty(amount)} zł`;

  return (
    <GlowArea className={GRID}>
      {error ? (
        <div className={cn(SPAN.wide, "grid [&>section]:content-center")}>
          <Notice alert title="Nie udało się policzyć miesiąca" action={<RetryButton />}>
            {error}
          </Notice>
        </div>
      ) : (
        <HeroCard
          month={monthName(today)}
          outlook={outlook}
          paymentsKnown={upcoming.error === null}
          satellites={
            outlook.spending
              ? mostUsed(limits, SATELLITES).map(limitSatellite)
              : expenses.slice(0, SATELLITES).map((e) => expenseSatellite(e, expensesHref(e.ids)))
          }
        />
      )}
      <WeekCard today={today} result={upcoming} />

      {!error && (
        <>
          {money.error ? (
            <FailedTile index={3} icon={Wallet} label="Na kontach" />
          ) : (
            <StatTile
              index={3}
              icon={Wallet}
              label="Na kontach"
              note={`${accountCount} ${pluralAccounts(accountCount)}`}
              total={total}
              change={changePercent(total, totalBefore)}
              goodWhenUp
              trend={totalTrend}
            />
          )}
          <StatTile
            index={4}
            icon={TrendingUp}
            label="Przychody"
            note={note(before.income)}
            total={now.income}
            change={changePercent(now.income, before.income)}
            goodWhenUp
            trend={trend.map(({ income }) => income)}
          />
          <StatTile
            accent
            index={5}
            icon={TrendingDown}
            label="Wydatki"
            note={note(before.expenses)}
            total={now.expenses}
            change={changePercent(now.expenses, before.expenses)}
            goodWhenUp={false}
            trend={trend.map(({ expenses }) => expenses)}
          />
          <StatTile
            index={6}
            icon={PiggyBank}
            label="Odłożone"
            note={goals.length > 0 ? `na ${goals.length} ${pluralGoals(goals.length)}` : "jeszcze bez celów"}
            total={putAside}
            change={changePercent(putAside, putAsideBefore)}
            goodWhenUp
            trend={putAsideTrend}
          />
        </>
      )}

      <QuickTiles
        index={7}
        month={monthGenitive(today)}
        goalHint={nearest && `${nearest.name}: brakuje ${shortMoney(goalMissing(nearest) ?? 0)}`}
      />

      {!error && (
        <>
          <MonthsChart
            index={13}
            months={months.map((flow) => ({
              ...flow,
              key: flow.month,
              short: monthName(flow.month).slice(0, 3).toLowerCase(),
              label: monthAndYear(flow.month),
            }))}
          />
          <CategoryDonut
            index={14}
            month={monthAndYear(today)}
            slices={slices.map(({ label, ids, total, category }, i) => ({
              label,
              total,
              color: category ? colors[i] : OTHER_COLOR,
              href: expensesHref(ids),
            }))}
          />
        </>
      )}
      <RecentEntries
        index={15}
        result={recent}
        categoryById={byId}
        accounts={money.accounts}
        today={today}
      />
    </GlowArea>
  );
}
