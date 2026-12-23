// Dane formularza limitu po stronie serwera (czysta logika).

import { AMOUNT_ERROR, parseAmount } from "@/lib/budget";
import { categoryValueError } from "@/lib/entry-input";
import { fail, fields, ok, text, type Parsed } from "@/lib/form-input";

export interface LimitFormValues {
  /** Kwota na miesiąc. */
  amount: string;
  categoryValue: string | null;
}

export interface LimitInput {
  /** W złotych. */
  limit: number;
  categoryValue: string;
}

// Błędy w kolejności pól formularza.
export function parseLimitInput(raw: unknown): Parsed<LimitInput> {
  const data = fields(raw);
  const limit = parseAmount(text(data.amount));
  if (limit === null) return fail(AMOUNT_ERROR);
  const categoryValue = text(data.categoryValue);
  const wrongCategory = categoryValueError(categoryValue);
  return wrongCategory ? fail(wrongCategory) : ok({ limit, categoryValue });
}
