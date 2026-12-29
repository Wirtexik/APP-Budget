import { goalStyle, type GoalLook } from "@/lib/goal-style";

export function GoalIcon({ goal, className }: { goal: GoalLook; className?: string }) {
  const { icon: Icon } = goalStyle(goal);
  return <Icon aria-hidden className={className} />;
}
