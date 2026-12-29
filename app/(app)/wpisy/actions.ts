"use server";

import { SESSION_EXPIRED, failed, type ActionResult } from "@/lib/action-result";
import { parseBalanceAnswer } from "@/lib/balance-question";
import { isId, parseEntryInput } from "@/lib/entry-input";
import { addEntry, removeEntry, updateEntry } from "@/lib/server/entries";
import { reply } from "@/lib/server/reply";
import { readSession } from "@/lib/server/session";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane.
// `answer` – odpowiedź na pytanie o saldo z poprzedniego wywołania.

/** `id === null` – nowy wpis. */
export async function saveEntryAction(
  id: unknown,
  values: unknown,
  answer: unknown
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (id !== null && !isId(id)) return failed("Niepoprawny wpis.");
  const input = parseEntryInput(values);
  if (!input.ok) return failed(input.error);
  const balance = parseBalanceAnswer(answer);
  return reply(
    id === null
      ? await addEntry(session, input.value, balance)
      : await updateEntry(session, id, input.value, balance)
  );
}

export async function deleteEntryAction(id: unknown, answer: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (!isId(id)) return failed("Niepoprawny wpis.");
  return reply(await removeEntry(session, id, parseBalanceAnswer(answer)));
}
