// Dane formularzy przelewów ze znajomymi po stronie serwera (czysta logika). Jak przy
// wpisach: akcję może wywołać każdy zalogowany z dowolną treścią.

import { AMOUNT_ERROR, parseAmount, type Id } from "@/lib/budget";
import {
  MAX_CATEGORY_NAME,
  MAX_DESCRIPTION,
  isId,
  newCategoryName,
} from "@/lib/entry-input";
import type { FriendTransferKind } from "@/lib/friend-transfers";
import { isDateKey } from "@/lib/history-query";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string) => ({ ok: false, error }) as const;
const ok = <T>(value: T) => ({ ok: true, value }) as const;
const fields = (raw: unknown) =>
  (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Mój wydatek z przelewu: kategoria, konto i dzień. */
export interface PayFormValues {
  categoryValue: string | null;
  /** null = konto główne. */
  accountId: Id | null;
  date: string;
}

export interface PayInput {
  categoryValue: string;
  accountId: Id | null;
  date: string;
}

export interface SendFormValues extends PayFormValues {
  friendId: Id | null;
  /** Bez domyślnego: od rodzaju zależy, jak przelew policzy druga osoba. */
  kind: FriendTransferKind | null;
  amount: string;
  title: string;
}

export interface SendInput extends PayInput {
  friendId: Id;
  kind: FriendTransferKind;
  amount: number;
  title: string;
}

export interface RequestFormValues {
  friendId: Id | null;
  amount: string;
  title: string;
  /** Dzień wydatku, gdy prośba powstaje z wpisu. */
  expenseDate: string | null;
}

export interface RequestInput {
  friendId: Id;
  amount: number;
  title: string;
  expenseDate: string | null;
}

export interface AcceptFormValues {
  /** Kwota, którą widział odbiorca, w groszach. */
  amount: number;
  accountId: Id | null;
  /** Wydatek, którego dotyczy zwrot; null = zapisz jako przychód. */
  expenseId: Id | null;
}

const PICK_FRIEND = "Wybierz znajomego.";
const NO_TITLE = "Napisz, za co. Zobaczy to też druga osoba.";

function parseTitle(raw: unknown): Parsed<string> {
  const title = text(raw);
  if (!title) return fail(NO_TITLE);
  if (title.length > MAX_DESCRIPTION) {
    return fail(`Tytuł może mieć najwyżej ${MAX_DESCRIPTION} znaków.`);
  }
  return ok(title);
}

// Błędy w kolejności pól formularza. `today` – przelew już się odbył, więc nie może
// mieć daty z przyszłości.
export function parsePayInput(raw: unknown, today: string): Parsed<PayInput> {
  const data = fields(raw);
  const categoryValue = text(data.categoryValue);
  const name = newCategoryName(categoryValue);
  if (!categoryValue || name === "") return fail("Wybierz kategorię.");
  if (name && name.length > MAX_CATEGORY_NAME) {
    return fail(`Nazwa kategorii może mieć najwyżej ${MAX_CATEGORY_NAME} znaków.`);
  }
  const accountId = data.accountId ?? null;
  if (accountId !== null && !isId(accountId)) return fail("Wybierz konto.");
  const date = text(data.date);
  if (!isDateKey(date)) return fail("Podaj datę.");
  if (date > today) return fail("Data przelewu nie może być z przyszłości.");
  return ok({ categoryValue, accountId, date });
}

export function parseSendInput(raw: unknown, today: string): Parsed<SendInput> {
  const { friendId, kind, ...data } = fields(raw);
  if (!isId(friendId)) return fail(PICK_FRIEND);
  if (kind !== "zwrot" && kind !== "darowizna") {
    return fail("Wybierz, czy to zwrot, czy darowizna.");
  }
  const amount = parseAmount(text(data.amount));
  if (amount === null) return fail(AMOUNT_ERROR);
  const title = parseTitle(data.title);
  if (!title.ok) return title;
  const own = parsePayInput(data, today);
  return own.ok ? ok({ friendId, kind, amount, title: title.value, ...own.value }) : own;
}

export function parseRequestInput(raw: unknown): Parsed<RequestInput> {
  const { friendId, ...data } = fields(raw);
  if (!isId(friendId)) return fail(PICK_FRIEND);
  const amount = parseAmount(text(data.amount));
  if (amount === null) return fail(AMOUNT_ERROR);
  const title = parseTitle(data.title);
  if (!title.ok) return title;
  const day = text(data.expenseDate);
  return ok({ friendId, amount, title: title.value, expenseDate: isDateKey(day) ? day : null });
}

export function parseAcceptInput(raw: unknown): Parsed<AcceptFormValues> {
  const { amount, accountId = null, expenseId = null } = fields(raw);
  if (typeof amount !== "number" || !Number.isInteger(amount)) return fail("Niepoprawny przelew.");
  if (accountId !== null && !isId(accountId)) return fail("Wybierz konto.");
  if (expenseId !== null && !isId(expenseId)) return fail("Wybierz wydatek.");
  return ok({ amount, accountId, expenseId });
}
