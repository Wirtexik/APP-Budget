import "server-only";

import { cache } from "react";

import { toGrosze, type Category, type Id } from "@/lib/budget";
import { monthStart } from "@/lib/dashboard";
import { errorMessage } from "@/lib/errors";
import { normalizeText } from "@/lib/filters";
import { monthSavings } from "@/lib/goals";
import type { LimitInput } from "@/lib/limit-input";
import { limitStatuses, type LimitStatus } from "@/lib/limits";
import { shortMoney } from "@/lib/money";
import { loadCategories, resolveCategory } from "@/lib/server/categories";
import { loadFlows } from "@/lib/server/dashboard";
import { loadGoals } from "@/lib/server/goals";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";

const NOT_FOUND = "Tej kategorii już nie ma. Odśwież stronę.";

export interface LimitsResult {
  error: string | null;
  limits: LimitStatus[];
}

// Limity bieżącego miesiąca, bez zaplanowanych płatności: te są potrzebne tylko na
// Pulpicie, a on ma je u siebie. `cache`: pyta o nie i widok, i jego nagłówek.
export const loadLimits = cache(
  async (session: ServerSession, today: string): Promise<LimitsResult> => {
    const [known, flows, saved] = await Promise.all([
      loadCategories(session),
      loadFlows(session, today, monthStart(today)),
      loadGoals(session, today),
    ]);
    const error = known.error ?? flows.error ?? saved.error;
    if (error) return { error, limits: [] };
    const { paidIn } = monthSavings(saved.changes, today);
    return { error: null, limits: limitStatuses(known.categories, flows.rows, [], paidIn, today) };
  }
);

// Stare duplikaty nazwy liczą się razem (`limitStatuses`), więc mają też ten sam limit.
async function writeLimit(
  { supabase, user }: ServerSession,
  categories: Category[],
  category: Category,
  limit: number | null
): Promise<string | null> {
  const name = normalizeText(category.name);
  const same = categories.filter((c) => c.type === category.type && normalizeText(c.name) === name);
  const { data, error } = await supabase
    .from("categories")
    .update({ monthly_limit: limit })
    .in("id", [...new Set([category.id, ...same.map(({ id }) => id)])])
    .eq("user_id", user.id)
    .select("id");
  if (error) return errorMessage(error);
  return data.length > 0 ? null : NOT_FOUND;
}

/** Zwraca komunikat po zapisie. */
export async function saveLimit(
  session: ServerSession,
  { limit, categoryValue }: LimitInput
): Promise<Outcome<string>> {
  const known = await loadCategories(session);
  if (known.error) return fail(known.error);
  const category = await resolveCategory(session, known.categories, { categoryValue, type: "wydatek" });
  if (category.error !== null) return category;

  const failure = await writeLimit(session, known.categories, category.value, limit);
  return failure
    ? fail(failure)
    : done(`Limit ${category.value.name}: ${shortMoney(toGrosze(limit))} na miesiąc`);
}

export async function removeLimit(session: ServerSession, id: Id): Promise<Outcome<string>> {
  const { error, categories } = await loadCategories(session);
  if (error) return fail(error);
  const category = categories.find((c) => c.id === id);
  if (!category) return fail(NOT_FOUND);

  const failure = await writeLimit(session, categories, category, null);
  return failure ? fail(failure) : done(`Usunięto limit ${category.name}`);
}
