"use client";

// Okna limitów i celów, dostępne z każdego widoku. Stoją w powłoce; widoki otwierają je
// przez `useBudgetEditor()`.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import type { GoalDetails } from "@/components/budgets/goal-card";
import { GoalForm } from "@/components/budgets/goal-form";
import { GoalSheet } from "@/components/budgets/goal-sheet";
import { LimitForm } from "@/components/budgets/limit-form";
import { MoveSheet, type MoveStart } from "@/components/budgets/move-sheet";
import { PayoutSheet } from "@/components/budgets/payout-sheet";
import { DictionaryStatus, useDictionary } from "@/components/entry/dictionary-provider";
import { GlassDialog } from "@/components/glass/dialog";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import type { EntryDictionary } from "@/lib/entry-memory";
import type { SavedGoal } from "@/lib/goals";
import type { LimitStatus } from "@/lib/limits";
import { warsawToday } from "@/lib/today";
import type { Transfer } from "@/lib/transfers";

/** Limit do zmiany. */
export type EditedLimit = Pick<LimitStatus, "category" | "limit">;

interface BudgetEditor {
  openNewLimit: () => void;
  openLimit: (limit: EditedLimit) => void;
  openNewGoal: () => void;
  /** Szczegóły celu z historią wpłat. */
  openGoal: (details: GoalDetails) => void;
  editGoal: (details: GoalDetails) => void;
  /** Nowa wpłata albo (`out`) wypłata; bez celów otwiera zakładanie pierwszego. */
  openMove: (start?: { goalId?: string; out?: boolean }) => void;
  editMove: (move: Transfer) => void;
  /** Zakończenie celu albo rozbicie skarbonki. */
  openPayout: (goal: SavedGoal) => void;
}

type Sheet =
  | { kind: "limit"; limit: EditedLimit | null }
  | { kind: "goal"; details: GoalDetails }
  | { kind: "goal-form"; details: GoalDetails | null }
  | { kind: "move"; start: MoveStart }
  | { kind: "payout"; goal: SavedGoal };

const BudgetContext = createContext<BudgetEditor | null>(null);

export function useBudgetEditor(): BudgetEditor {
  const editor = useContext(BudgetContext);
  if (!editor) throw new Error("useBudgetEditor działa tylko wewnątrz <BudgetProvider>.");
  return editor;
}

/** Nazwa okna dla czytnika ekranu. */
function labelOf(sheet: Sheet) {
  switch (sheet.kind) {
    case "limit":
      return sheet.limit ? `Limit ${sheet.limit.category.name}` : "Nowy limit";
    case "goal":
      return `Cel ${sheet.details.goal.name}`;
    case "goal-form":
      return sheet.details ? `Edytuj cel ${sheet.details.goal.name}` : "Nowy cel";
    case "move":
      return sheet.start.out ? "Wypłata z celu" : "Wpłata na cel";
    case "payout":
      return sheet.goal.is_piggy ? "Rozbij skarbonkę" : `Zakończ cel ${sheet.goal.name}`;
  }
}

function SheetContent({
  sheet,
  dictionary: { categories, accounts, goals },
  today,
  onClose,
  onBusyChange,
}: {
  sheet: Sheet;
  dictionary: EntryDictionary;
  today: string;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const common = { onClose, onBusyChange };
  switch (sheet.kind) {
    case "limit":
      return <LimitForm limit={sheet.limit} categories={categories} {...common} />;
    case "goal":
      return (
        <GoalSheet
          details={sheet.details}
          accounts={accounts}
          categories={categories}
          today={today}
          {...common}
        />
      );
    case "payout":
      return <PayoutSheet goal={sheet.goal} accounts={accounts} today={today} {...common} />;
    case "move":
      if (sheet.start.move || goals.length > 0) {
        return <MoveSheet start={sheet.start} goals={goals} accounts={accounts} today={today} {...common} />;
      }
      return <GoalForm goal={null} removable={false} accounts={accounts} today={today} {...common} />;
    case "goal-form":
      return (
        <GoalForm
          goal={sheet.details?.goal ?? null}
          removable={sheet.details?.moves.length === 0}
          accounts={accounts}
          today={today}
          {...common}
        />
      );
  }
}

export function BudgetProvider({ children }: { children: ReactNode }) {
  const { dictionary } = useDictionary();
  // `key` wymusza świeżą treść przy każdym otwarciu, także przejściu między oknami.
  const [state, setState] = useState<{ key: number; open: boolean; sheet: Sheet }>({
    key: 0,
    open: false,
    sheet: { kind: "limit", limit: null },
  });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback((sheet: Sheet) => {
    setToday(warsawToday());
    setState(({ key }) => ({ key: key + 1, open: true, sheet }));
  }, []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const editor = useMemo<BudgetEditor>(
    () => ({
      openNewLimit: () => open({ kind: "limit", limit: null }),
      openLimit: (limit) => open({ kind: "limit", limit }),
      openNewGoal: () => open({ kind: "goal-form", details: null }),
      openGoal: (details) => open({ kind: "goal", details }),
      editGoal: (details) => open({ kind: "goal-form", details }),
      openMove: ({ goalId, out = false } = {}) =>
        open({ kind: "move", start: { move: null, goalId, out } }),
      editMove: (move) => open({ kind: "move", start: { move, out: move.goal_out } }),
      openPayout: (goal) => open({ kind: "payout", goal }),
    }),
    [open]
  );

  return (
    <BudgetContext.Provider value={editor}>
      {children}
      <GlassDialog
        open={state.open}
        onClose={close}
        locked={busy}
        label={labelOf(state.sheet)}
        className={FORM_SHEET}
      >
        {state.key > 0 &&
          (dictionary ? (
            <SheetContent
              key={state.key}
              sheet={state.sheet}
              dictionary={dictionary}
              today={today}
              onClose={close}
              onBusyChange={setBusy}
            />
          ) : (
            <DictionaryStatus onClose={close} />
          ))}
      </GlassDialog>
    </BudgetContext.Provider>
  );
}
