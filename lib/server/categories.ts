import "server-only";

import { cache } from "react";

import type { Category, CategoryRef } from "@/lib/budget";
import {
  DEFAULT_CATEGORIES,
  defaultValue,
  existingCategoryValue,
  isPiggyBreak,
  reservedCategoryMessage,
  sameCategory,
  userValue,
} from "@/lib/categories";
import type { StyledCategory } from "@/lib/category-style";
import { newCategoryName, type EntryInput } from "@/lib/entry-input";
import { errorMessage } from "@/lib/errors";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";

const COLUMNS = "id, name, type, monthly_limit, icon, color";
const PICK_CATEGORY = "Wybierz kategorię.";

export interface CategoriesResult {
  error: string | null;
  categories: Category[];
}

export const loadCategories = cache(
  async ({ supabase, user }: ServerSession): Promise<CategoriesResult> => {
    const { data, error } = await supabase
      .from("categories")
      .select(COLUMNS)
      .eq("user_id", user.id)
      .order("name");
    return { error: error ? errorMessage(error) : null, categories: (data ?? []) as Category[] };
  }
);

export async function createCategory(
  { supabase, user }: ServerSession,
  { name, type, icon, color }: StyledCategory
): Promise<Outcome<Category>> {
  const { data, error } = await supabase
    .from("categories")
    .insert({ user_id: user.id, name, type, icon, color })
    .select(COLUMNS)
    .single();
  return error ? fail(errorMessage(error)) : done(data as Category);
}

/** Kategoria domyślna: ta z bazy albo założona przy pierwszym użyciu. */
export async function ensureCategory(
  session: ServerSession,
  target: CategoryRef
): Promise<Outcome<Category>> {
  const { error, categories } = await loadCategories(session);
  if (error) return fail(error);
  const saved = categories.find((c) => sameCategory(c, target));
  return saved ? done(saved) : createCategory(session, target);
}

// Kategoria wybrana w formularzu. Domyślna powstaje w bazie przy pierwszym
// użyciu, nowa – jeśli takiej jeszcze nie ma.
export async function resolveCategory(
  session: ServerSession,
  categories: Category[],
  { categoryValue, type }: Pick<EntryInput, "categoryValue" | "type">
): Promise<Outcome<Category>> {
  let wanted = categoryValue;
  const name = newCategoryName(categoryValue);
  if (name !== null) {
    const target = { name, type };
    const reserved = reservedCategoryMessage(target);
    if (reserved) return fail(reserved);
    const existing = existingCategoryValue(categories, target);
    if (!existing) return createCategory(session, target);
    wanted = existing;
  }

  const own = categories.find((c) => userValue(c) === wanted);
  const target = own ?? DEFAULT_CATEGORIES.find((c) => defaultValue(c) === wanted);
  // Rozbicie skarbonki zapisuje tylko skarbonka.
  if (!target || target.type !== type || isPiggyBreak(target)) return fail(PICK_CATEGORY);
  const saved = own ?? categories.find((c) => sameCategory(c, target));
  return saved ? done(saved) : createCategory(session, target);
}
