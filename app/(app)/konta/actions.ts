"use server";

import { refresh } from "next/cache";

import {
  BALANCE_ERROR,
  parseAccountInput,
  parseBalance,
  parseNewAccountInput,
} from "@/lib/account-input";
import { SESSION_EXPIRED, failed, type ActionResult } from "@/lib/action-result";
import { parseBalanceAnswer } from "@/lib/balance-question";
import { isId } from "@/lib/entry-input";
import { addAccount, removeAccount, updateAccount } from "@/lib/server/accounts";
import { alignAccount } from "@/lib/server/alignment";
import { nextMissed, settleMissed, type MissedEntry } from "@/lib/server/missed";
import { reply } from "@/lib/server/reply";
import { readSession } from "@/lib/server/session";
import { removeTransfer, saveTransfer } from "@/lib/server/transfers";
import { warsawToday } from "@/lib/today";
import { parseTransferInput } from "@/lib/transfer-input";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane.
// `answer` – odpowiedź na pytanie o saldo z poprzedniego wywołania.

const BAD_ACCOUNT = "Niepoprawne konto.";
const BAD_TRANSFER = "Niepoprawny transfer.";

/** Udany zapis konta: do odpowiedzi dokłada odświeżony widok. */
function saved(message: string): ActionResult {
  refresh();
  return { error: null, message };
}

/** `id === null` – nowe konto, razem z saldem początkowym. */
export async function saveAccountAction(id: unknown, values: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);

  if (id === null) {
    const input = parseNewAccountInput(values, warsawToday());
    if (!input.ok) return failed(input.error);
    const { error } = await addAccount(session, input.value);
    return error === null ? saved(`Dodano konto ${input.value.name}`) : failed(error);
  }

  if (!isId(id)) return failed(BAD_ACCOUNT);
  const input = parseAccountInput(values);
  if (!input.ok) return failed(input.error);
  const { error } = await updateAccount(session, id, input.value);
  return error === null ? saved("Zapisano zmiany") : failed(error);
}

export async function deleteAccountAction(id: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (!isId(id)) return failed(BAD_ACCOUNT);
  const { error } = await removeAccount(session, id);
  return error === null ? saved("Usunięto konto") : failed(error);
}

/**
 * „Wyrównaj saldo”: `balance` to tekst z pola, `pending` – id ruchów, których bank
 * jeszcze nie rozliczył, `complete` – czy wszystko z dziś jest już wpisane.
 */
export async function alignAccountAction(
  id: unknown,
  balance: unknown,
  pending: unknown,
  complete: unknown
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (!isId(id)) return failed(BAD_ACCOUNT);
  const target = typeof balance === "string" ? parseBalance(balance) : null;
  if (target === null) return failed(BALANCE_ERROR);
  if (typeof complete !== "boolean") {
    return failed("Zaznacz, czy wszystko z dziś jest już wpisane.");
  }
  const waiting = new Set(Array.isArray(pending) ? pending.filter(isId) : []);
  return reply(await alignAccount(session, id, target, waiting, complete));
}

/** `id === null` – nowy transfer; `confirmed` – zapisz, nawet gdy na koncie jest za mało. */
export async function saveTransferAction(
  id: unknown,
  values: unknown,
  confirmed: unknown,
  answer: unknown
): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (id !== null && !isId(id)) return failed(BAD_TRANSFER);
  const input = parseTransferInput(values);
  if (!input.ok) return failed(input.error);
  return reply(
    await saveTransfer(session, id, input.value, {
      confirmed: confirmed === true,
      answer: parseBalanceAnswer(answer),
    })
  );
}

export async function deleteTransferAction(id: unknown, answer: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  if (!isId(id)) return failed(BAD_TRANSFER);
  return reply(await removeTransfer(session, id, parseBalanceAnswer(answer)));
}

export interface MissedResult {
  error: string | null;
  /** Następny wpis, o który trzeba zapytać. */
  next: MissedEntry | null;
}

/** Odpowiedź na pytanie o wpis dodany poza wersją 2.0; bez `id` samo sprawdzenie. */
export async function missedEntryAction(id: unknown, answer: unknown): Promise<MissedResult> {
  const session = await readSession();
  if (!session) return { error: SESSION_EXPIRED, next: null };
  if (!isId(id)) {
    const { error, value } = await nextMissed(session);
    return { error, next: value };
  }
  const { error, value } = await settleMissed(session, id, parseBalanceAnswer(answer));
  refresh();
  return { error, next: value };
}
