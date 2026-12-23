"use server";

import { SESSION_EXPIRED, failed, type ActionResult } from "@/lib/action-result";
import { parseBalanceAnswer } from "@/lib/balance-question";
import { isId } from "@/lib/entry-input";
import {
  parseGoalInput,
  parseMoveInput,
  parsePayoutInput,
  parsePiggyInput,
} from "@/lib/goal-input";
import { parseLimitInput } from "@/lib/limit-input";
import { breakPiggy, closeGoal, saveMove } from "@/lib/server/goal-moves";
import { loadGoals, removeGoal, reopenGoal, saveGoal, savePiggy } from "@/lib/server/goals";
import { removeLimit, saveLimit } from "@/lib/server/limits";
import { fail, type Outcome } from "@/lib/server/outcome";
import { reply, saved } from "@/lib/server/reply";
import { readSession, type ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane.
// `answer` – odpowiedź na pytanie o saldo z poprzedniego wywołania, `confirmed` – zapisz,
// nawet gdy na koncie jest za mało.

const BAD_GOAL = "Niepoprawny cel.";

/** Zapis, który nie rusza sald; `work` zwraca sam komunikat. */
async function run(work: (session: ServerSession) => Promise<Outcome<string>>): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  const { error, value } = await work(session);
  return error === null ? saved(value) : failed(error);
}

/** Nowy limit albo nowa kwota istniejącego. */
export async function saveLimitAction(values: unknown): Promise<ActionResult> {
  const input = parseLimitInput(values);
  return input.ok ? run((session) => saveLimit(session, input.value)) : failed(input.error);
}

export async function deleteLimitAction(categoryId: unknown): Promise<ActionResult> {
  return isId(categoryId)
    ? run((session) => removeLimit(session, categoryId))
    : failed("Niepoprawna kategoria.");
}

/** `id === null` – nowy cel. */
export async function saveGoalAction(id: unknown, values: unknown): Promise<ActionResult> {
  if (id !== null && !isId(id)) return failed(BAD_GOAL);
  return run(async (session) => {
    const today = warsawToday();
    const { error, goals } = await loadGoals(session, today);
    if (error) return fail(error);
    const goal = goals.find((g) => g.id === id) ?? null;
    if (id !== null && !goal) return fail("Tego celu już nie ma. Odśwież stronę.");

    if (goal?.is_piggy) {
      const input = parsePiggyInput(values, today, goal);
      return input.ok ? savePiggy(session, goal.id, input.value) : fail(input.error);
    }
    const input = parseGoalInput(values, today, goal);
    return input.ok ? saveGoal(session, id, input.value) : fail(input.error);
  });
}

export async function deleteGoalAction(id: unknown): Promise<ActionResult> {
  return isId(id) ? run((session) => removeGoal(session, id)) : failed(BAD_GOAL);
}

export async function reopenGoalAction(id: unknown): Promise<ActionResult> {
  return isId(id) ? run((session) => reopenGoal(session, id)) : failed(BAD_GOAL);
}

/** `id === null` – nowa wpłata albo (`out`) wypłata. */
export async function saveMoveAction(
  id: unknown,
  out: unknown,
  values: unknown,
  confirmed: unknown,
  answer: unknown
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (id !== null && !isId(id)) return failed("Niepoprawna wpłata.");
  const input = parseMoveInput(values, out === true, warsawToday());
  if (!input.ok) return failed(input.error);
  return reply(
    await saveMove(session, id, input.value, {
      confirmed: confirmed === true,
      answer: parseBalanceAnswer(answer),
    })
  );
}

/** Zakończenie celu; bez `id` rozbicie skarbonki. */
export async function payoutAction(
  id: unknown,
  values: unknown,
  confirmed: unknown,
  answer: unknown
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (id !== null && !isId(id)) return failed(BAD_GOAL);
  const input = parsePayoutInput(values, warsawToday());
  if (!input.ok) return failed(input.error);
  const known = parseBalanceAnswer(answer);
  return reply(
    id === null
      ? await breakPiggy(session, input.value, known)
      : await closeGoal(session, id, input.value, { confirmed: confirmed === true, answer: known })
  );
}
