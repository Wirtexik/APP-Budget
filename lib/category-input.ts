// Dane formularza kategorii z Ustawień po stronie serwera (czysta logika).

import type { CategoryType } from "@/lib/budget";
import { isCategoryIcon } from "@/lib/category-style";
import { categoryValueError, newCategoryValue } from "@/lib/entry-input";
import { fail, fields, ok, text, type Parsed } from "@/lib/form-input";
import { isPaletteKey } from "@/lib/palette";

/** Klucze z lib/category-style.ts i lib/palette.ts; null = wygląd domyślny. */
export interface CategoryLookInput {
  icon: string | null;
  color: string | null;
}

export interface CategoryInput extends CategoryLookInput {
  name: string;
  type: CategoryType;
}

/** W domyślnej kategorii zmienia się tylko to. Nieznany wygląd nie jest powodem, żeby odrzucić zapis. */
export function parseCategoryLook(raw: unknown): CategoryLookInput {
  const { icon, color } = fields(raw);
  return {
    icon: isCategoryIcon(icon) ? icon : null,
    color: isPaletteKey(color) ? color : null,
  };
}

// Błędy w kolejności pól formularza.
export function parseCategoryInput(raw: unknown): Parsed<CategoryInput> {
  const data = fields(raw);
  const name = text(data.name);
  const wrongName = categoryValueError(newCategoryValue(name));
  if (wrongName) return fail(wrongName);
  const { type } = data;
  if (type !== "wydatek" && type !== "przychod") return fail("Wybierz wydatek albo przychód.");
  return ok({ name, type, ...parseCategoryLook(raw) });
}
