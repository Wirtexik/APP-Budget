// Odpowiedź akcji serwera dla okien i formularzy wersji 2.0.

import type { BalanceQuestion } from "@/lib/balance-question";
import { thrownMessage } from "@/lib/errors";

export interface ActionResult {
  /** Komunikat błędu; null po udanym zapisie. */
  error: string | null;
  /** Co powiedzieć po sukcesie. */
  message: string;
  /** Drugie zdanie komunikatu, np. dlaczego saldo się nie zmieniło. */
  note?: string | null;
  /** Nic nie zapisano: `message` mówi, na co trzeba się najpierw zgodzić. */
  confirm?: boolean;
  /** Nic nie zapisano: od odpowiedzi zależy saldo. */
  question?: BalanceQuestion;
}

/** Wynik zapisu, który zmienia salda, po stronie serwera. */
export type SaveResult =
  | { state: "saved"; message: string; note: string | null }
  | { state: "question"; question: BalanceQuestion }
  /** Na koncie jest za mało; zapis wymaga potwierdzenia. */
  | { state: "short"; message: string };

export const failed = (error: string): ActionResult => ({ error, message: "" });

export const SESSION_EXPIRED = "Sesja wygasła – zaloguj się ponownie.";

/** Wywołanie akcji z przeglądarki: zerwane połączenie rzuca wyjątek zamiast zwrócić błąd. */
export async function attempt(action: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await action();
  } catch (thrown) {
    return failed(thrownMessage(thrown));
  }
}
