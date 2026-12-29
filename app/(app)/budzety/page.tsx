import { ClosedGoals } from "@/components/budgets/closed-goals";
import { GoalCard, UnusedPiggyCard, type GoalDetails } from "@/components/budgets/goal-card";
import { LimitsCard } from "@/components/budgets/limits-card";
import { NoGoalsCard } from "@/components/budgets/no-goals-card";
import { GlowArea } from "@/components/glass/glow";
import { GRID, SPAN } from "@/components/glass/grid";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { loadGoals } from "@/lib/server/goals";
import { loadLimits } from "@/lib/server/limits";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

export default async function BudgetsPage() {
  const session = await requireSession();
  const today = warsawToday();
  const [{ error, limits }, saved] = await Promise.all([
    loadLimits(session, today),
    loadGoals(session, today),
  ]);
  const failure = error ?? saved.error;
  if (failure) {
    return (
      <Notice alert title="Nie udało się wczytać limitów i celów" action={<RetryButton />}>
        {failure}
      </Notice>
    );
  }

  const details = saved.goals.map((goal): GoalDetails => ({
    goal,
    moves: saved.moves.filter((move) => move.goal?.id === goal.id),
    piggy: goal.is_piggy ? saved.piggy : null,
  }));
  const active = details.filter(({ goal }) => goal.closed_on === null);
  const closed = details.filter(({ goal }) => goal.closed_on !== null);

  return (
    <GlowArea className={GRID}>
      <LimitsCard index={1} limits={limits} />
      {active.map((item, i) => (
        <GoalCard key={item.goal.id} index={i + 2} details={item} today={today} />
      ))}
      {active.length === 0 && <NoGoalsCard index={2} />}
      {saved.piggy === null && <UnusedPiggyCard index={active.length + 2} />}
      {closed.length > 0 && (
        <div className={SPAN.full}>
          <ClosedGoals goals={closed} today={today} />
        </div>
      )}
    </GlowArea>
  );
}
