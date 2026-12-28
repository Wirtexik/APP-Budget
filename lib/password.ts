// Zmiana hasła (czysta logika): co sprawdzić przed wysłaniem i co znaczy odmowa Supabase.
// Samą zmianę robi `changePassword` w lib/supabase.ts.

import { SESSION_EXPIRED } from "@/lib/action-result";
import { thrownMessage } from "@/lib/errors";

export const MIN_PASSWORD = 8;
/** Tyle przyjmuje Supabase. Liczą się bajty, a polska litera ma dwa. */
const MAX_BYTES = 72;

export interface PasswordValues {
  current: string;
  next: string;
  repeated: string;
}

const WRONG_CURRENT = "Obecne hasło jest nieprawidłowe.";
const SAME = "Nowe hasło jest takie samo jak obecne.";

/** Pierwszy błąd w kolejności pól; null, gdy można wysłać. */
export function passwordError({ current, next, repeated }: PasswordValues): string | null {
  if (!current) return "Podaj obecne hasło.";
  if ([...next].length < MIN_PASSWORD) {
    return `Nowe hasło musi mieć co najmniej ${MIN_PASSWORD} znaków.`;
  }
  if (new TextEncoder().encode(next).length > MAX_BYTES) {
    return `Nowe hasło jest za długie. Może mieć najwyżej ${MAX_BYTES} znaki, a polska litera liczy się za dwa.`;
  }
  if (next === current) return SAME;
  return next === repeated ? null : "Powtórzone hasło jest inne niż nowe.";
}

const FAILURES: Partial<Record<string, string>> = {
  invalid_credentials: WRONG_CURRENT,
  current_password_invalid: WRONG_CURRENT,
  same_password: SAME,
  over_request_rate_limit: "Za dużo prób. Poczekaj kilka minut i spróbuj ponownie.",
  session_expired: SESSION_EXPIRED,
  session_not_found: SESSION_EXPIRED,
};

/** Wymagania ustawia się w panelu Supabase, więc aplikacja zna je dopiero z odmowy. */
const WEAK: Partial<Record<string, string>> = {
  length: "Nowe hasło jest za krótkie.",
  characters: "Nowe hasło jest za proste. Użyj małych i wielkich liter, cyfr i znaków specjalnych.",
  pwned: "To hasło jest na listach haseł, które wyciekły. Wybierz inne.",
};

export interface AuthFailure {
  code?: string;
  message: string;
  /** Tylko przy `weak_password`. */
  reasons?: string[];
}

export function passwordFailure({ code, message, reasons = [] }: AuthFailure): string {
  if (code === "weak_password") {
    return reasons.map((reason) => WEAK[reason]).find(Boolean) ?? "Nowe hasło jest za słabe.";
  }
  return (code && FAILURES[code]) || thrownMessage(message);
}
