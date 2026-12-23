import "server-only";

import { cache } from "react";

import { TRANSACTION_COLUMNS, toGrosze, type Id, type Transaction } from "@/lib/budget";
import { PIGGY_DEPOSIT, isPiggyBreak, isSaving } from "@/lib/categories";
import { errorMessage, type ErrorOverrides } from "@/lib/errors";
import type { GoalInput, PiggyInput } from "@/lib/goal-input";
import {
  GOAL_COLUMNS,
  savedGoals,
  savingChanges,
  type Goal,
  type GoalChange,
  type GoalRef,
  type SavedGoal,
} from "@/lib/goals";
import { fetchAllPages } from "@/lib/paging";
import { summarizePiggyBank, type PiggyBankSummary } from "@/lib/piggy-bank";
import { loadCategories } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { TRANSFER_COLUMNS, toTransfer, type Transfer, type TransferData } from "@/lib/transfers";

// Cele razem z wpłatami. Ile jest w celu, pilnuje też baza (`goal_changed` w migracji
// 20261223230000): nigdy mniej niż zero, a w zakończonym zawsze zero.

const NOT_FOUND = "Tego celu już nie ma. Odśwież stronę.";
export const GOAL_ERRORS: ErrorOverrides = {
  "23503": "Wybrane konto już nie istnieje. Odśwież stronę i wybierz ponownie.",
  "23505": "Masz już cel o tej nazwie.",
  "23514": "Z tego celu wypłacono już więcej, niż by w nim zostało. Najpierw popraw wypłatę.",
};

export interface GoalsResult {
  error: string | null;
  /** Także zakończone; w kolejności dodania, skarbonka na końcu. */
  goals: SavedGoal[];
  /** Wpłaty i wypłaty, od najnowszych. */
  moves: Transfer[];
  /** null, gdy skarbonki nikt nie używał. */
  piggy: PiggyBankSummary | null;
  /** Wszystkie zmiany odłożonej sumy, razem ze skarbonką. */
  changes: GoalChange[];
}

const failed = (error: string): GoalsResult => ({
  error,
  goals: [],
  moves: [],
  piggy: null,
  changes: [],
});

/** Nazwy i ikony celów do list transferów. */
export const loadGoalRefs = cache(
  async ({ supabase, user }: ServerSession): Promise<Outcome<Map<Id, GoalRef>>> => {
    const { data, error } = await supabase
      .from("goals")
      .select("id, name, icon")
      .eq("user_id", user.id);
    if (error) return fail(errorMessage(error));
    return done(new Map((data as GoalRef[]).map((goal) => [goal.id, goal])));
  }
);

// Stara wersja zapisuje tylko wpisy skarbonki, więc cel dla niej zakłada 2.0. Przy pierwszym
// otwarciu robi to kilka żądań naraz; wygrywa jedno, a reszta czyta jego wiersz.
async function addPiggy({ supabase, user }: ServerSession): Promise<Outcome<Goal>> {
  const added = await supabase
    .from("goals")
    .insert({ user_id: user.id, name: PIGGY_DEPOSIT.name, is_piggy: true })
    .select(GOAL_COLUMNS)
    .single();
  if (!added.error) return done(added.data as Goal);
  if (added.error.code !== "23505") return fail(errorMessage(added.error));

  const { data, error } = await supabase
    .from("goals")
    .select(GOAL_COLUMNS)
    .eq("user_id", user.id)
    .eq("is_piggy", true)
    .single();
  return error ? fail(errorMessage(error)) : done(data as Goal);
}

export const loadGoals = cache(
  async (session: ServerSession, today: string): Promise<GoalsResult> => {
    const { supabase, user } = session;
    const { error, categories } = await loadCategories(session);
    if (error) return failed(error);

    const piggyIds = categories.filter(isSaving).map(({ id }) => id);
    const [rows, moved, entries] = await Promise.all([
      supabase
        .from("goals")
        .select(GOAL_COLUMNS)
        .eq("user_id", user.id)
        .order("created_at")
        .order("id"),
      fetchAllPages<TransferData>((first, last) =>
        supabase
          .from("transfers")
          .select(TRANSFER_COLUMNS)
          .eq("user_id", user.id)
          .not("goal_id", "is", null)
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(first, last)
      ),
      piggyIds.length > 0
        ? fetchAllPages<Transaction>((first, last) =>
            supabase
              .from("transactions")
              .select(TRANSACTION_COLUMNS)
              .eq("user_id", user.id)
              .in("category_id", piggyIds)
              .order("date")
              .order("id")
              .range(first, last)
          )
        : { error: null, rows: [] },
    ]);
    const failure = (rows.error ? errorMessage(rows.error) : null) ?? moved.error ?? entries.error;
    if (failure) return failed(failure);

    const goals = (rows.data ?? []) as Goal[];
    if (entries.rows.length > 0 && !goals.some((goal) => goal.is_piggy)) {
      const piggy = await addPiggy(session);
      if (piggy.error !== null) return failed(piggy.error);
      goals.push(piggy.value);
    }

    const breakId = categories.find(isPiggyBreak)?.id ?? null;
    const piggy = goals.some((goal) => goal.is_piggy)
      ? summarizePiggyBank(entries.rows, breakId, today)
      : null;
    const goalById = new Map(goals.map((goal): [Id, GoalRef] => [goal.id, goal]));
    const moves = moved.rows.map((row) => toTransfer(row, null, goalById));
    return {
      error: null,
      goals: savedGoals(goals, moves, toGrosze(piggy?.current.amount ?? 0)),
      moves,
      piggy,
      changes: savingChanges(
        moves,
        entries.rows,
        goals.find((goal) => goal.is_piggy)?.id ?? null,
        new Map(categories.map((c) => [c.id, c])),
        today
      ),
    };
  }
);

/** `id === null` – nowy cel. Zwraca komunikat. */
export async function saveGoal(
  { supabase, user }: ServerSession,
  id: Id | null,
  { name, icon, target, deadline, accountId, opening }: GoalInput
): Promise<Outcome<string>> {
  const row = { name, icon, target, deadline, account_id: accountId, opening_amount: opening };
  if (id === null) {
    const { error } = await supabase.from("goals").insert({ ...row, user_id: user.id });
    return error ? fail(errorMessage(error, GOAL_ERRORS)) : done(`Dodano cel ${name}`);
  }
  const { data, error } = await supabase
    .from("goals")
    .update(row)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error, GOAL_ERRORS));
  return data.length > 0 ? done("Zapisano zmiany") : fail(NOT_FOUND);
}

/** Skarbonka: tylko kwota do zebrania i termin. */
export async function savePiggy(
  { supabase, user }: ServerSession,
  id: Id,
  input: PiggyInput
): Promise<Outcome<string>> {
  const { data, error } = await supabase
    .from("goals")
    .update(input)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error));
  return data.length > 0 ? done("Zapisano zmiany") : fail(NOT_FOUND);
}

/** Tylko cel bez wpłat; z wpłatami można go zakończyć. */
export async function removeGoal(
  { supabase, user }: ServerSession,
  id: Id
): Promise<Outcome<string>> {
  const { data, error } = await supabase
    .from("goals")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("name");
  if (error) {
    return fail(
      errorMessage(error, { "23503": "Cel ma wpłaty, więc nie da się go usunąć. Możesz go zakończyć." })
    );
  }
  return data.length > 0 ? done(`Usunięto cel ${data[0].name as string}`) : fail(NOT_FOUND);
}

/** Zakończony cel znów przyjmuje wpłaty. */
export async function reopenGoal(
  { supabase, user }: ServerSession,
  id: Id
): Promise<Outcome<string>> {
  const { data, error } = await supabase
    .from("goals")
    .update({ closed_on: null })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("name");
  if (error) return fail(errorMessage(error, GOAL_ERRORS));
  return data.length > 0 ? done(`Wznowiono cel ${data[0].name as string}`) : fail(NOT_FOUND);
}
