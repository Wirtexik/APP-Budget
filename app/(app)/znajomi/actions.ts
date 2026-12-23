"use server";

import { SESSION_EXPIRED, failed, type ActionResult, type SaveResult } from "@/lib/action-result";
import { parseBalanceAnswer } from "@/lib/balance-question";
import { isId } from "@/lib/entry-input";
import { CODE_LENGTH, cleanCode } from "@/lib/friends";
import {
  parseAcceptInput,
  parsePayInput,
  parseRequestInput,
  parseSendInput,
} from "@/lib/friend-input";
import {
  acceptTransfer,
  closeTransfer,
  declineTransfer,
  payRequest,
  requestRefund,
  sendTransfer,
  withdrawTransfer,
} from "@/lib/server/friend-decisions";
import { answerInvite, inviteFriend, removeFriend, renewCode } from "@/lib/server/friends";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import { removeRefund } from "@/lib/server/refunds";
import { reply } from "@/lib/server/reply";
import { readSession, type ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane.
// `answer` – odpowiedź na pytanie o saldo z poprzedniego wywołania.

const BAD_ID = "Niepoprawna sprawa.";

async function run(
  work: (session: ServerSession) => Promise<Outcome<SaveResult>>
): Promise<ActionResult> {
  const session = await readSession();
  return session ? reply(await work(session)) : failed(SESSION_EXPIRED);
}

/** Zmiana, która nie rusza sald; `work` zwraca sam komunikat. */
const runSimple = (work: (session: ServerSession) => Promise<Outcome<string>>) =>
  run(async (session) => {
    const { error, value } = await work(session);
    return error === null ? done({ state: "saved", message: value, note: null }) : fail(error);
  });

const withId = (id: unknown, work: (session: ServerSession, id: string) => Promise<Outcome<string>>) =>
  runSimple(async (session) => (isId(id) ? work(session, id) : fail(BAD_ID)));

export async function inviteFriendAction(code: unknown): Promise<ActionResult> {
  const typed = typeof code === "string" ? cleanCode(code) : "";
  if (typed.length !== CODE_LENGTH) return failed("Kod ma 8 znaków, np. K7QF-2MXD.");
  return runSimple((session) => inviteFriend(session, typed));
}

export async function renewCodeAction(): Promise<ActionResult> {
  return runSimple(renewCode);
}

export async function answerInviteAction(id: unknown, accept: unknown): Promise<ActionResult> {
  return withId(id, (session, friendId) => answerInvite(session, friendId, accept === true));
}

export async function removeFriendAction(id: unknown): Promise<ActionResult> {
  return withId(id, removeFriend);
}

export async function sendTransferAction(values: unknown, answer: unknown): Promise<ActionResult> {
  const input = parseSendInput(values, warsawToday());
  if (!input.ok) return failed(input.error);
  return run((session) => sendTransfer(session, input.value, parseBalanceAnswer(answer)));
}

export async function requestRefundAction(values: unknown): Promise<ActionResult> {
  const input = parseRequestInput(values);
  if (!input.ok) return failed(input.error);
  return runSimple((session) => requestRefund(session, input.value));
}

export async function payRequestAction(
  id: unknown,
  values: unknown,
  answer: unknown
): Promise<ActionResult> {
  if (!isId(id)) return failed(BAD_ID);
  const input = parsePayInput(values, warsawToday());
  if (!input.ok) return failed(input.error);
  return run((session) => payRequest(session, id, input.value, parseBalanceAnswer(answer)));
}

export async function acceptTransferAction(
  id: unknown,
  values: unknown,
  answer: unknown
): Promise<ActionResult> {
  if (!isId(id)) return failed(BAD_ID);
  const input = parseAcceptInput(values);
  if (!input.ok) return failed(input.error);
  return run((session) => acceptTransfer(session, id, input.value, parseBalanceAnswer(answer)));
}

export async function declineTransferAction(id: unknown): Promise<ActionResult> {
  return withId(id, declineTransfer);
}

export async function closeTransferAction(id: unknown): Promise<ActionResult> {
  return withId(id, closeTransfer);
}

export async function withdrawTransferAction(id: unknown, answer: unknown): Promise<ActionResult> {
  if (!isId(id)) return failed(BAD_ID);
  return run((session) => withdrawTransfer(session, id, parseBalanceAnswer(answer)));
}

/** Cofa przyjęcie zwrotu (id wiersza z listy Transakcji). */
export async function removeRefundAction(id: unknown, answer: unknown): Promise<ActionResult> {
  if (!isId(id)) return failed(BAD_ID);
  return run((session) => removeRefund(session, id, parseBalanceAnswer(answer)));
}
