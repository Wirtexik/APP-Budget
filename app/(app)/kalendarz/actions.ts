"use server";

import { SESSION_EXPIRED, failed, type ActionResult } from "@/lib/action-result";
import { parseBalanceAnswer } from "@/lib/balance-question";
import { parseDayMove } from "@/lib/day-move";
import { moveEntries } from "@/lib/server/day-moves";
import { reply } from "@/lib/server/reply";
import { readSession } from "@/lib/server/session";

// Akcja serwera to publiczny punkt wejścia: sama sprawdza sesję i dane.
// `answer` – odpowiedź na pytanie o saldo z poprzedniego wywołania.

/** Przenosi wpisy na inny dzień; `raw` to `DayMove`, także ten, który cofa przeniesienie. */
export async function moveEntriesAction(raw: unknown, answer: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  const move = parseDayMove(raw);
  if (!move) return failed("Niepoprawne przeniesienie wpisu.");
  return reply(await moveEntries(session, move, parseBalanceAnswer(answer)));
}
