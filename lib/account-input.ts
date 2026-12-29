// Dane formularzy konta po stronie serwera (czysta logika).

import { ACCOUNT_KINDS, type AccountKind } from "@/lib/accounts";
import { isAccountIcon } from "@/lib/account-style";
import { parseAmount } from "@/lib/budget";
import { isDateKey } from "@/lib/history-query";
import { isPaletteKey } from "@/lib/palette";

export const MAX_ACCOUNT_NAME = 40;

export interface AccountFormValues {
  name: string;
  kind: AccountKind;
  icon: string | null;
  color: string | null;
  hidden: boolean;
  /** Tylko przy zakładaniu: ile jest na koncie i od którego dnia to liczyć. */
  balance: string;
  date: string;
}

export interface AccountInput {
  name: string;
  kind: AccountKind;
  icon: string | null;
  color: string | null;
  hidden: boolean;
}

export interface NewAccountInput extends AccountInput {
  /** W złotych, może być ujemne. */
  balance: number;
  date: string;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const BALANCE_ERROR =
  "Podaj saldo, np. 1250,50 albo −300 (najwyżej 2 miejsca po przecinku).";

/** Saldo wpisane przez użytkownika, w złotych. W odróżnieniu od kwoty wpisu może być zerem albo minusem. */
export function parseBalance(raw: string): number | null {
  const compact = raw.replace(/\s/g, "");
  const digits = compact.replace(/^[-−]/, "");
  if (/^0+([.,]0{0,2})?$/.test(digits)) return 0;
  const value = parseAmount(digits);
  return value !== null && digits !== compact ? -value : value;
}

const asRecord = (raw: unknown) =>
  (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

export function parseAccountInput(raw: unknown): Parsed<AccountInput> {
  const data = asRecord(raw);
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (!name) return { ok: false, error: "Podaj nazwę konta." };
  if (name.length > MAX_ACCOUNT_NAME) {
    return { ok: false, error: `Nazwa konta może mieć najwyżej ${MAX_ACCOUNT_NAME} znaków.` };
  }
  const kind = ACCOUNT_KINDS.find(({ value }) => value === data.kind)?.value;
  if (!kind) return { ok: false, error: "Wybierz rodzaj konta." };
  return {
    ok: true,
    value: {
      name,
      kind,
      // Nieznany wygląd nie jest powodem, żeby odrzucić konto.
      icon: isAccountIcon(data.icon) ? data.icon : null,
      color: isPaletteKey(data.color) ? data.color : null,
      hidden: data.hidden === true,
    },
  };
}

export function parseNewAccountInput(raw: unknown, today: string): Parsed<NewAccountInput> {
  const account = parseAccountInput(raw);
  if (!account.ok) return account;
  const data = asRecord(raw);

  const typed = typeof data.balance === "string" ? data.balance.trim() : "";
  const balance = typed === "" ? 0 : parseBalance(typed);
  if (balance === null) return { ok: false, error: BALANCE_ERROR };

  const date = typeof data.date === "string" ? data.date : "";
  if (!isDateKey(date)) return { ok: false, error: "Podaj datę." };
  if (date > today) return { ok: false, error: "Data salda nie może być w przyszłości." };
  return { ok: true, value: { ...account.value, balance, date } };
}
