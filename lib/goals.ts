// Cele (czysta logika): ile w nich jest, ile brakuje i jak zmieniała się odłożona suma.
// Cel leży na swoim koncie, a wpłata i wypłata to transfery z podpisanym celem. Skarbonka
// ze starej wersji też jest celem, ale bez konta: jej wrzucenia i rozbicia to wpisy
// (lib/piggy-bank.ts). Kwoty w groszach. Pobieranie: lib/server/goals.ts.

import type { TotalChange } from "@/lib/accounts";
import { plural, toGrosze, type Category, type Id, type Transaction } from "@/lib/budget";
import { isPiggyBreak, isSaving } from "@/lib/categories";
import { monthStart } from "@/lib/dashboard";
import { partOf, shortMoney } from "@/lib/money";
import { longDate } from "@/lib/piggy-bank";
import type { TransferInput } from "@/lib/transfer-input";
import type { Transfer } from "@/lib/transfers";

/** Tyle o celu wystarcza na listach transferów. */
export interface GoalRef {
  id: Id;
  name: string;
  /** Klucz z lib/goal-style.ts; null = ikona domyślna. */
  icon: string | null;
}

export interface Goal extends GoalRef {
  /** W złotych; null tylko w skarbonce, która nie ma ustalonej kwoty. */
  target: number | null;
  deadline: string | null;
  /** Konto, na którym leżą pieniądze; null tylko w skarbonce. */
  account_id: Id | null;
  /** Ile było odłożone, zanim cel trafił do aplikacji, w złotych. */
  opening_amount: number;
  /** Dzień zakończenia; null = trwa. */
  closed_on: string | null;
  is_piggy: boolean;
  created_at: string;
}

/** Kolumny `goals` odpowiadające typowi Goal. */
export const GOAL_COLUMNS =
  "id, name, icon, target, deadline, account_id, opening_amount, closed_on, is_piggy, created_at";

export interface SavedGoal extends Goal {
  /** Ile w nim teraz jest. */
  saved: number;
}

export const pluralGoals = (n: number) => plural(n, "cel", "cele", "celów");

/** Zmiana kwoty w celu: wpłata dodatnia, wypłata ujemna. */
export const moveAmount = ({ amount, goal_out }: Pick<Transfer, "amount" | "goal_out">) =>
  (goal_out ? -1 : 1) * toGrosze(amount);

/** Cele z kwotami, w kolejności dodania; skarbonka na końcu. `piggy` – ile jest w skarbonce. */
export function savedGoals(goals: Goal[], moves: Transfer[], piggy: number): SavedGoal[] {
  const moved = new Map<Id, number>();
  for (const move of moves) {
    if (move.goal) moved.set(move.goal.id, (moved.get(move.goal.id) ?? 0) + moveAmount(move));
  }
  return goals
    .map((goal) => ({
      ...goal,
      saved: goal.is_piggy ? piggy : toGrosze(goal.opening_amount) + (moved.get(goal.id) ?? 0),
    }))
    .sort((a, b) => Number(a.is_piggy) - Number(b.is_piggy));
}

export const openGoals = <T extends Goal>(goals: T[]) =>
  goals.filter(({ closed_on }) => closed_on === null);

type Amounts = Pick<SavedGoal, "saved" | "target">;

/** W dół, żeby „100%” znaczyło, że naprawdę nic nie brakuje; null bez ustalonej kwoty. */
export const goalPercent = ({ saved, target }: Amounts) =>
  target === null ? null : Math.floor((saved / toGrosze(target)) * 100);

export const goalMissing = ({ saved, target }: Amounts) =>
  target === null ? null : Math.max(0, toGrosze(target) - saved);

/** „brakuje 1 800 zł” albo „cel osiągnięty”; null bez ustalonej kwoty. */
export function goalStatus(goal: Amounts): string | null {
  const missing = goalMissing(goal);
  if (missing === null) return null;
  return missing === 0 ? "cel osiągnięty" : `brakuje ${shortMoney(missing)}`;
}

/** „4 200 z 6 000 zł”, a bez ustalonej kwoty samo „350 zł”. */
export const goalAmounts = ({ saved, target }: Amounts) =>
  target === null ? shortMoney(saved) : partOf(saved, toGrosze(target));

const months = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7));

/** „do 1 lipca 2027, po 258 zł miesięcznie”; null, gdy cel nie ma terminu. */
export function goalDeadline(goal: Amounts & Pick<Goal, "deadline">, today: string) {
  const { deadline } = goal;
  if (deadline === null) return null;
  const day = longDate(deadline, today);
  const missing = goalMissing(goal);
  if (!missing) return `do ${day}`;
  if (deadline < today) return `termin minął ${day}`;
  // Licząc z bieżącym miesiącem, bez miesiąca terminu.
  const left = months(deadline) - months(today);
  return left > 1
    ? `do ${day}, po ${shortMoney(Math.ceil(missing / left / 100) * 100)} miesięcznie`
    : `do ${day}`;
}

/** Cel, któremu najmniej brakuje do końca; null, gdy żaden nie czeka na wpłatę. */
export function nearestGoal(goals: SavedGoal[]): SavedGoal | null {
  const waiting = openGoals(goals).filter((goal) => goalMissing(goal));
  return waiting.reduce<SavedGoal | null>(
    (best, goal) => (best && (goalPercent(best) ?? 0) >= (goalPercent(goal) ?? 0) ? best : goal),
    null
  );
}

/** Ile z pieniędzy na koncie jest odłożone na cele. */
export const reservedOn = (goals: SavedGoal[], accountId: Id) =>
  goals.reduce((sum, goal) => (goal.account_id === accountId ? sum + goal.saved : sum), 0);

/** Cele po zapisie: bez poprzedniej wersji tej wpłaty, za to z nową. */
export const goalsAfter = (
  goals: SavedGoal[],
  previous: Transfer | null,
  next: Pick<TransferInput, "amount" | "goal">
): SavedGoal[] =>
  goals.map((goal) => {
    let { saved } = goal;
    if (previous?.goal?.id === goal.id) saved -= moveAmount(previous);
    if (next.goal?.id === goal.id) saved += moveAmount({ amount: next.amount, goal_out: next.goal.out });
    return { ...goal, saved };
  });

/** Komunikat po wpłacie: „Wakacje: 4 700 z 6 000 zł”; po wypłacie, ile zostało. */
export function moveMessage(goal: SavedGoal, out: boolean): string {
  if (out) return `Wypłacono z celu ${goal.name}. Zostało w nim ${shortMoney(goal.saved)}.`;
  return goalMissing(goal) === 0
    ? `Cel ${goal.name} osiągnięty: ${goalAmounts(goal)}`
    : `${goal.name}: ${goalAmounts(goal)}`;
}

/** Wpłata (dodatnia) albo wypłata z jednego celu. */
export interface GoalChange extends TotalChange {
  goalId: Id | null;
}

/** Wpłaty i wypłaty do dziś, razem z wpisami skarbonki; `piggyId` to jej cel. */
export function savingChanges(
  moves: Transfer[],
  entries: Pick<Transaction, "amount" | "date" | "category_id">[],
  piggyId: Id | null,
  categoryById: Map<Id, Category>,
  today: string
): GoalChange[] {
  const changes = moves.map((move): GoalChange => ({
    goalId: move.goal?.id ?? null,
    date: move.date.slice(0, 10),
    amount: moveAmount(move),
  }));
  for (const { amount, date, category_id } of entries) {
    const category = category_id ? categoryById.get(category_id) : undefined;
    if (!isSaving(category)) continue;
    changes.push({
      goalId: piggyId,
      date: date.slice(0, 10),
      amount: (isPiggyBreak(category) ? -1 : 1) * toGrosze(amount),
    });
  }
  return changes.filter(({ date }) => date <= today);
}

/** Ile było w celu na koniec podanego dnia. */
export const savedOn = (goal: SavedGoal, changes: GoalChange[], day: string) =>
  changes.reduce(
    (sum, { goalId, date, amount }) => (goalId === goal.id && date > day ? sum - amount : sum),
    goal.saved
  );

export interface MonthSavings {
  /** Same wpłaty; tyle liczy się do planu odkładania. */
  paidIn: number;
  /** Wpłaty bez wypłat; ujemne, gdy więcej wróciło, niż odłożono. */
  net: number;
}

/** Odkładanie od początku miesiąca (albo od `from`) do podanego dnia. */
export function monthSavings(
  changes: TotalChange[],
  until: string,
  from = monthStart(until)
): MonthSavings {
  const savings: MonthSavings = { paidIn: 0, net: 0 };
  for (const { date, amount } of changes) {
    if (date < from || date > until) continue;
    savings.net += amount;
    if (amount > 0) savings.paidIn += amount;
  }
  return savings;
}
