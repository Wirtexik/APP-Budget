"use server";

import { SESSION_EXPIRED, failed, type ActionResult } from "@/lib/action-result";
import { parseBalanceAnswer } from "@/lib/balance-question";
import { isId } from "@/lib/entry-input";
import { isHintKey } from "@/lib/recurring-hints";
import { parsePayInput, parseRuleInput } from "@/lib/recurring-input";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import {
  findRule,
  hideHint,
  payRule,
  removeRule,
  saveRule,
  setRuleActive,
  type RuleSaved,
} from "@/lib/server/recurring";
import { reply, saved } from "@/lib/server/reply";
import { readSession, type ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane. Po zapisie
// i wznowieniu o saldo pyta okno (`useAskMissed`): dopiero baza wie, czy termin wypadł dziś.

const BAD_RULE = "Niepoprawna stała płatność.";

async function run(
  work: (session: ServerSession) => Promise<Outcome<RuleSaved>>
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  const { error, value } = await work(session);
  return error === null ? { ...saved(value.message), note: value.note } : failed(error);
}

/** `id === null` – nowa stała płatność. */
export async function saveRuleAction(id: unknown, values: unknown): Promise<ActionResult> {
  if (id !== null && !isId(id)) return failed(BAD_RULE);
  return run(async (session) => {
    const rule = id === null ? done(null) : await findRule(session, id);
    if (rule.error !== null) return rule;
    const input = parseRuleInput(values, warsawToday(), rule.value);
    return input.ok ? saveRule(session, rule.value, input.value) : fail(input.error);
  });
}

/** „Zapłacone”; `answer` – odpowiedź na pytanie o saldo z poprzedniego wywołania. */
export async function payRuleAction(
  id: unknown,
  values: unknown,
  answer: unknown
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (!isId(id)) return failed(BAD_RULE);
  const input = parsePayInput(values);
  if (!input.ok) return failed(input.error);
  return reply(await payRule(session, id, input.value, parseBalanceAnswer(answer)));
}

export async function toggleRuleAction(id: unknown, active: unknown): Promise<ActionResult> {
  return isId(id) && typeof active === "boolean"
    ? run((session) => setRuleActive(session, id, active))
    : failed(BAD_RULE);
}

export async function deleteRuleAction(id: unknown): Promise<ActionResult> {
  return isId(id) ? run((session) => removeRule(session, id)) : failed(BAD_RULE);
}

export async function hideHintAction(key: unknown): Promise<ActionResult> {
  if (!isHintKey(key)) return failed("Niepoprawna podpowiedź.");
  return run(async (session) => {
    const { error, value } = await hideHint(session, key);
    return error === null ? done({ message: value, note: null }) : fail(error);
  });
}
