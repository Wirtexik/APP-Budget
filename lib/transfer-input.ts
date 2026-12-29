// Dane formularza transferu po stronie serwera (czysta logika). Jak przy wpisach:
// akcję może wywołać każdy zalogowany z dowolną treścią.

import { AMOUNT_ERROR, parseAmount, type Id } from "@/lib/budget";
import { MAX_DESCRIPTION, isId } from "@/lib/entry-input";
import { isDateKey } from "@/lib/history-query";

export interface TransferFormValues {
  from: Id;
  to: Id;
  amount: string;
  date: string;
  /** Puste = bez opłaty. */
  fee: string;
  description: string;
}

export interface TransferInput {
  from: Id;
  to: Id;
  amount: number;
  date: string;
  fee: number | null;
  description: string | null;
  /** Wpłata na cel albo wypłata z niego; null = zwykły transfer. */
  goal: { id: Id; out: boolean } | null;
}

export type ParsedTransfer = { ok: true; value: TransferInput } | { ok: false; error: string };

const fail = (error: string): ParsedTransfer => ({ ok: false, error });
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

// Błędy w kolejności pól formularza.
export function parseTransferInput(raw: unknown): ParsedTransfer {
  const data = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const { from, to } = data;
  if (!isId(from) || !isId(to)) return fail("Wybierz oba konta.");
  if (from === to) return fail("Wybierz dwa różne konta.");

  if (!text(data.amount)) return fail("Podaj kwotę transferu.");
  const amount = parseAmount(text(data.amount));
  if (amount === null) return fail(AMOUNT_ERROR);

  const date = text(data.date);
  if (!isDateKey(date)) return fail("Podaj datę.");

  // „0” w polu opłaty znaczy to samo co puste pole.
  const typedFee = text(data.fee);
  const noFee = typedFee === "" || /^0+([.,]0{0,2})?$/.test(typedFee);
  const fee = noFee ? null : parseAmount(typedFee);
  if (!noFee && fee === null) return fail("Popraw opłatę: najwyżej 2 miejsca po przecinku.");

  const description = text(data.description);
  if (description.length > MAX_DESCRIPTION) {
    return fail(`Opis może mieć najwyżej ${MAX_DESCRIPTION} znaków.`);
  }
  return {
    ok: true,
    // Cel podpisuje tylko okno wpłaty (lib/goal-input.ts).
    value: { from, to, amount, date, fee, description: description || null, goal: null },
  };
}
