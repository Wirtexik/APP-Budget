import { cookies } from "next/headers";
import { PiggyBank, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { CategoryDonut } from "@/components/dashboard/category-donut";
import { GRID, SPAN } from "@/components/glass/grid";
import { HeroCard } from "@/components/dashboard/hero-card";
import { MonthsChart } from "@/components/dashboard/months-chart";
import { QuickTiles } from "@/components/dashboard/quick-tiles";
import { RecentEntries } from "@/components/dashboard/recent-entries";
import { FailedTile, SoonTile, StatTile } from "@/components/dashboard/stat-tile";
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
import { MONTH_NAMES, formatDate, type Id } from "@/lib/budget";
import { categoryStyle } from "@/lib/category-style";
import { OTHER_COLOR, chartColors } from "@/lib/chart-colors";
import {
  changePercent,
  comparisonDay,
  expenseSlices,
  expensesByCategory,
  flowUntil,
  monthEnds,
  monthFlows,
  monthGenitive,
  monthOutlook,
} from "@/lib/dashboard";
import { EMPTY_QUERY, historyParams, periodPresets } from "@/lib/history-query";
import { wholeZloty } from "@/lib/money";
import { loadFlows, loadPayments, loadRecent, loadTotal } from "@/lib/server/dashboard";
import { loadCategories } from "@/lib/server/categories";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";
import { MERGE_COOKIE, isMerging } from "@/lib/ui-cookies";
import { cn } from "@/lib/utils";

/** Ile kategorii mieści się wokół pierścienia. */
const SATELLITES = 6;
/** Z ilu ostatnich miesięcy jest linia trendu na kaflach. */
const TREND_MONTHS = 7;

/** Nazwa miesiąca z daty albo z `RRRR-MM`, w mianowniku. */
const monthName = (key: string) => MONTH_NAMES[Number(key.slice(5, 7)) - 1];
const monthAndYear = (key: string) => `${monthName(key)} ${key.slice(0, 4)}`;

export default async function DashboardPage() {
  const [session, store] = await Promise.all([requireSession(), cookies()]);
  const today = warsawToday();
  const merge = isMerging(store.get(MERGE_COOKIE)?.value);

  const [known, flows, upcoming, recent, money] = await Promise.all([
    loadCategories(session),
    loadFlows(session, today),
    loadPayments(session, today),
    loadRecent(session, today, merge),
    loadTotal(session, today),
  ]);
  const { rows } = flows;
  const error = known.error ?? flows.error;
  const byId = new Map(known.categories.map((c) => [c.id, c]));

  const until = comparisonDay(today);
  const before = flowUntil(rows, byId, until);
  const now = flowUntil(rows, byId, today);
  const months = monthFlows(rows, byId, today);
  const trend = months.slice(-TREND_MONTHS);

  const total = totalBalance(money.accounts);
  const accountCount = visibleAccounts(money.accounts).length;
  const [totalBefore, ...totalTrend] = totalsOn(
    [until, ...monthEnds(today, TREND_MONTHS)],
    total,
    totalChanges(rows, money.transfers, money.refunds, byId, money.accounts)
  );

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
          outlook={monthOutlook(now, upcoming.payments, today)}
          paymentsKnown={upcoming.error === null}
          satellites={expenses.slice(0, SATELLITES).map(({ category, ids, total }) => ({
            label: category.name.trim(),
            total,
            icon: categoryStyle(category).icon,
            href: expensesHref(ids),
          }))}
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
          <SoonTile
            index={6}
            icon={PiggyBank}
            label="Odłożone"
            note="na wszystkie cele"
            view="budzety"
          />
        </>
      )}

      <QuickTiles index={7} month={monthGenitive(today)} />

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
