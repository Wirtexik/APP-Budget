"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { moveEntriesAction } from "@/app/(app)/kalendarz/actions";
import { useAnsweredSave } from "@/components/accounts/balance-question";
import { useNotifications } from "@/components/notifications/notifications-provider";
import type { BalanceAnswer } from "@/lib/balance-question";
import { withMoved, type CalendarDay } from "@/lib/calendar";
import { moveBack, moveTo, type DayMove } from "@/lib/day-move";
import type { EntryGroup } from "@/lib/entry-groups";

/** Tyle czasu jest na „Cofnij”. */
const UNDO_MS = 8_000;

/**
 * Przenoszenie wpisów między dniami. Wpis od razu stoi na nowym miejscu, a gdy zapis się nie
 * uda albo ktoś wróci z pytania o saldo, sam wraca na stare.
 */
export function useDayMoves(days: CalendarDay[]) {
  const save = useAnsweredSave();
  const { reload } = useNotifications();
  const [saving, startTransition] = useTransition();
  const [shown, showMoved] = useOptimistic(
    days,
    (current, { row, to }: { row: EntryGroup; to: string }) => withMoved(current, row, to)
  );

  function run(
    row: EntryGroup,
    move: DayMove,
    answer: BalanceAnswer | null,
    onUndo?: (answer: BalanceAnswer | null) => void
  ) {
    startTransition(async () => {
      showMoved({ row, to: move.to });
      const saved = await save((given) => moveEntriesAction(move, given), answer);
      if (!saved) return;
      const { error, message, note } = saved.result;
      if (error !== null) {
        toast.error(onUndo ? "Nie przeniesiono wpisu" : "Nie cofnięto", { description: error });
        return;
      }
      toast.success(message, {
        description: note,
        ...(onUndo && {
          duration: UNDO_MS,
          action: { label: "Cofnij", onClick: () => onUndo(saved.answer) },
        }),
      });
      // Zmiana miesiąca albo dnia mogła przekroczyć limit.
      void reload();
    });
  }

  /** `row` – wiersz takich samych wpisów z jednego dnia. */
  function move(row: EntryGroup, to: string, onUndone: () => void) {
    run(row, moveTo(row.entries, to), null, (answer) => {
      onUndone();
      // Z tą samą odpowiedzią o saldzie, więc cofnięcie o nic nie pyta.
      run(row, moveBack(row.entries, to), answer);
    });
  }

  return { days: shown, saving, move };
}
