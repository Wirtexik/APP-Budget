import "server-only";

import { cache } from "react";

import type { Category, CategoryRef } from "@/lib/budget";
import { sameCategory } from "@/lib/categories";
import { errorMessage } from "@/lib/errors";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";

export interface CategoriesResult {
  error: string | null;
  categories: Category[];
}

export const loadCategories = cache(
  async ({ supabase, user }: ServerSession): Promise<CategoriesResult> => {
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, type")
      .eq("user_id", user.id)
      .order("name");
    return { error: error ? errorMessage(error) : null, categories: (data ?? []) as Category[] };
  }
);

export async function createCategory(
  { supabase, user }: ServerSession,
  { name, type }: CategoryRef
): Promise<Outcome<Category>> {
  const { data, error } = await supabase
    .from("categories")
    .insert({ user_id: user.id, name, type })
    .select("id, name, type")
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
