// Dane formularza wpisu po stronie serwera (czysta logika). Akcję serwera może
// wywołać każdy zalogowany z dowolną treścią, więc nic nie zakładamy o kształcie.

import type { CategoryType, Id } from "@/lib/budget";
import { validateTransactionInput } from "@/lib/transaction-input";

/** Nowa kategoria wpisana wprost w formularzu wpisu: „nowa:Ogród”. */
const NEW_PREFIX = "nowa:";
export const newCategoryValue = (name: string) => `${NEW_PREFIX}${name}`;
export const newCategoryName = (value: string) =>
  value.startsWith(NEW_PREFIX) ? value.slice(NEW_PREFIX.length).trim() : null;

export const MAX_DESCRIPTION = 200;
export const MAX_CATEGORY_NAME = 40;

export interface EntryFormValues {
  amount: string;
  type: CategoryType;
  categoryValue: string | null;
  /** null = konto główne. */
  accountId: Id | null;
  date: string;
  description: string;
}

export interface EntryInput {
  amount: number;
  type: CategoryType;
  categoryValue: string;
  accountId: Id | null;
  date: string;
  description: string | null;
}

export type ParsedEntry = { ok: true; value: EntryInput } | { ok: false; error: string };

const text = (value: unknown) => (typeof value === "string" ? value : "");

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is Id => typeof value === "string" && UUID.test(value);

export function parseEntryInput(raw: unknown): ParsedEntry {
  const data = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const type = data.type === "przychod" || data.type === "wydatek" ? data.type : null;
  if (!type) return { ok: false, error: "Wybierz wydatek albo przychód." };

  const checked = validateTransactionInput({
    amount: text(data.amount),
    date: text(data.date),
    categoryValue: text(data.categoryValue) || null,
  });
  if (!checked.ok) return checked;

  const name = newCategoryName(checked.value.categoryValue);
  if (name === "") return { ok: false, error: "Podaj nazwę kategorii." };
  if (name && name.length > MAX_CATEGORY_NAME) {
    return { ok: false, error: `Nazwa kategorii może mieć najwyżej ${MAX_CATEGORY_NAME} znaków.` };
  }

  const accountId = data.accountId ?? null;
  if (accountId !== null && !isId(accountId)) return { ok: false, error: "Wybierz konto." };

  const description = text(data.description).trim();
  if (description.length > MAX_DESCRIPTION) {
    return { ok: false, error: `Opis może mieć najwyżej ${MAX_DESCRIPTION} znaków.` };
  }
  return {
    ok: true,
    value: { ...checked.value, type, accountId, description: description || null },
  };
}
