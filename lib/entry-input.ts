// Dane formularza wpisu po stronie serwera (czysta logika). Akcję serwera może
// wywołać każdy zalogowany z dowolną treścią, więc nic nie zakładamy o kształcie.

import { toGrosze, type CategoryType, type Entry, type Id } from "@/lib/budget";
import { money } from "@/lib/money";
import { validateTransactionInput } from "@/lib/transaction-input";

/** Nowa kategoria wpisana wprost w formularzu wpisu: „nowa:Ogród”. */
const NEW_PREFIX = "nowa:";
export const newCategoryValue = (name: string) => `${NEW_PREFIX}${name}`;
export const newCategoryName = (value: string) =>
  value.startsWith(NEW_PREFIX) ? value.slice(NEW_PREFIX.length).trim() : null;

export const MAX_DESCRIPTION = 200;
export const MAX_CATEGORY_NAME = 40;

/** Co jest nie tak z wyborem kategorii w formularzu; null, gdy wszystko w porządku. */
export function categoryValueError(value: string): string | null {
  const name = newCategoryName(value);
  if (name === "") return "Podaj nazwę kategorii.";
  if (name && name.length > MAX_CATEGORY_NAME) {
    return `Nazwa kategorii może mieć najwyżej ${MAX_CATEGORY_NAME} znaków.`;
  }
  return value ? null : "Wybierz kategorię.";
}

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

  const wrongCategory = categoryValueError(checked.value.categoryValue);
  if (wrongCategory) return { ok: false, error: wrongCategory };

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

/**
 * Czego nie da się zmienić we wydatku ze zwrotem i we wpisie z przelewu ze znajomym;
 * null, gdy zmiana jest w porządku. `type` – dotychczasowy typ wpisu.
 */
export function linkedEntryError(
  entry: Pick<Entry, "refunded" | "friend_transfer_id">,
  type: CategoryType | undefined,
  input: Pick<EntryInput, "amount" | "type" | "date">,
  today: string
): string | null {
  const returned = toGrosze(entry.refunded);
  if (returned > 0 && input.type !== "wydatek") {
    return "Ten wydatek ma zwrot, więc nie może być przychodem. Najpierw cofnij zwrot.";
  }
  if (toGrosze(input.amount) < returned) {
    return `Z tego wydatku wróciło już ${money(returned)}, więc kwota nie może być mniejsza.`;
  }
  if (entry.friend_transfer_id === null) return null;
  if (type && input.type !== type) {
    return "To przelew ze znajomym, więc rodzaju wpisu nie da się zmienić.";
  }
  return input.date > today ? "Przelew ze znajomym nie może mieć daty z przyszłości." : null;
}
