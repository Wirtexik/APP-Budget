"use client";

import type { CSSProperties } from "react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { GoalIcon } from "@/components/budgets/goal-icon";
import { GoalRing } from "@/components/budgets/goal-ring";
import { useEntryEditor } from "@/components/entry/entry-provider";
import { Glow } from "@/components/glass/glow";
import { SPAN, TOUCH_WRAP } from "@/components/glass/grid";
import { PIGGY_DEPOSIT, defaultValue } from "@/lib/categories";
import { goalAmounts, goalDeadline, goalPercent, goalStatus, type SavedGoal } from "@/lib/goals";
import { piggyBankMeta, type PiggyBankSummary } from "@/lib/piggy-bank";
import type { Transfer } from "@/lib/transfers";
import { cn } from "@/lib/utils";

export interface GoalDetails {
  goal: SavedGoal;
  /** Wpłaty i wypłaty tego celu, od najnowszych. */
  moves: Transfer[];
  /** Tylko dla skarbonki: bieżąca zawartość i rozbite wcześniej. */
  piggy: PiggyBankSummary | null;
}

/**
 * Na telefonie karta ma całą szerokość: pierścień z lewej, obok niego napisy. Na najwęższym
 * ekranie pierścień jest mniejszy, żeby nazwa nie łamała się w środku słowa.
 */
const PHONE_TILE =
  "@max-[600px]:col-span-12 @max-[600px]:min-h-[136px] @max-[600px]:items-start @max-[600px]:justify-center @max-[600px]:p-4 @max-[600px]:pl-[136px] @max-[600px]:text-left @max-[310px]:pl-[112px]";
const PHONE_RING =
  "@max-[600px]:absolute @max-[600px]:top-1/2 @max-[600px]:left-4 @max-[600px]:my-0 @max-[600px]:w-[104px] @max-[600px]:-translate-y-1/2 @max-[310px]:w-[84px]";

/** Wygląd karty celu: nazwa, stan, pierścień i kwota. */
function GoalTile({
  index,
  goal,
  status,
  deadline = null,
  onClick,
}: {
  index: number;
  goal: Pick<SavedGoal, "name" | "icon" | "is_piggy" | "saved" | "target">;
  status: string;
  deadline?: string | null;
  onClick: () => void;
}) {
  const percent = goalPercent(goal);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        SPAN.third,
        "rise glow-card glass-card flex cursor-pointer flex-col items-center rounded-[26px] p-5 text-center transition-transform duration-[450ms] ease-spring hover:-translate-y-1",
        PHONE_TILE
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <span className="flex max-w-full items-center gap-2 text-lg @max-[600px]:items-start font-semibold tracking-[-0.01em]">
        <GoalIcon goal={goal} className="size-[18px] shrink-0 @max-[600px]:mt-[3px]" />
        <span title={goal.name} className={cn("min-w-0 truncate", TOUCH_WRAP)}>
          {goal.name}
        </span>
      </span>
      <span
        className={cn(
          "text-sm @max-[600px]:text-balance",
          percent !== null && percent >= 100 ? "font-medium text-positive" : "text-ink-soft"
        )}
      >
        {/* Kropka zostaje przy pierwszej części, gdy napis się łamie. */}
        {status.replace(" · ", "\u00a0· ")}
      </span>
      <GoalRing percent={percent} className={PHONE_RING} />
      <span className="tabular-nums">{goalAmounts(goal)}</span>
      {deadline && <span className="mt-0.5 text-[13px] text-ink-soft">{deadline}</span>}
    </button>
  );
}

/** Cel z pierścieniem; kliknięcie otwiera wpłaty, historię i edycję. */
export function GoalCard({
  index,
  details,
  today,
}: {
  index: number;
  details: GoalDetails;
  today: string;
}) {
  const { openGoal } = useBudgetEditor();
  const { goal, piggy } = details;

  return (
    <GoalTile
      index={index}
      goal={goal}
      status={goalStatus(goal) ?? (piggy && piggyBankMeta(piggy.current, today)) ?? "pusta"}
      deadline={goalDeadline(goal, today)}
      onClick={() => openGoal(details)}
    />
  );
}

const UNUSED_PIGGY = {
  name: PIGGY_DEPOSIT.name,
  icon: null,
  is_piggy: true,
  saved: 0,
  target: null,
};

/**
 * Skarbonka przed pierwszą wpłatą, kiedy nie ma jeszcze wiersza w bazie. Kliknięcie otwiera
 * nowy wpis z jej kategorią, a po zapisie jej miejsce zajmuje zwykła karta.
 */
export function UnusedPiggyCard({ index }: { index: number }) {
  const { openNew } = useEntryEditor();

  return (
    <GoalTile
      index={index}
      goal={UNUSED_PIGGY}
      status="pusta"
      onClick={() =>
        openNew({ type: PIGGY_DEPOSIT.type, categoryValue: defaultValue(PIGGY_DEPOSIT) })
      }
    />
  );
}
