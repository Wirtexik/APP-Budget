import "server-only";

import type { Category, CategoryRef } from "@/lib/budget";
import {
  duplicateCategoryMessage,
  reservedCategoryMessage,
  sameCategory,
  userValue,
} from "@/lib/categories";
import type { CategoryInput, CategoryLookInput } from "@/lib/category-input";
import { findOwn, isUsed, moveTargets, type UsageRow } from "@/lib/category-settings";
import { errorMessage } from "@/lib/errors";
import { createCategory, loadCategories, resolveCategory } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";

// Zapisy z Ustawień; każdy zwraca komunikat dla użytkownika.

const NOT_FOUND = "Tej kategorii już nie ma. Odśwież stronę.";

/** Ile wpisów i stałych płatności ma każda kategoria. */
export async function loadUsage({ supabase }: ServerSession): Promise<Outcome<UsageRow[]>> {
  const { data, error } = await supabase.rpc("category_usage");
  return error ? fail(errorMessage(error)) : done((data ?? []) as UsageRow[]);
}

const nameError = (categories: Category[], input: CategoryRef) =>
  reservedCategoryMessage(input) ?? duplicateCategoryMessage(categories, input);

export async function addCategory(
  session: ServerSession,
  input: CategoryInput
): Promise<Outcome<string>> {
  const known = await loadCategories(session);
  if (known.error) return fail(known.error);
  const wrongName = nameError(known.categories, input);
  if (wrongName) return fail(wrongName);

  const { error } = await createCategory(session, input);
  return error === null ? done(`Dodano kategorię ${input.name}`) : fail(error);
}

async function write(
  { supabase, user }: ServerSession,
  categories: Category[],
  change: Partial<Omit<Category, "id">>
): Promise<string | null> {
  const { data, error } = await supabase
    .from("categories")
    .update(change)
    .in("id", categories.map(({ id }) => id))
    .eq("user_id", user.id)
    .select("id");
  if (error) return errorMessage(error);
  // Przy braku uprawnień (RLS) baza nie zgłasza błędu, tylko zmienia 0 wierszy.
  return data.length > 0 ? null : NOT_FOUND;
}

/** Ikona i kolor kategorii domyślnej; wiersz w bazie powstaje przy pierwszej zmianie. */
export async function styleDefault(
  session: ServerSession,
  category: CategoryRef,
  { icon, color }: CategoryLookInput
): Promise<Outcome<string>> {
  const known = await loadCategories(session);
  if (known.error) return fail(known.error);
  // Stare duplikaty nazwy liczą się razem, więc wyglądają też tak samo.
  const rows = known.categories.filter((c) => sameCategory(c, category));
  const error =
    rows.length > 0
      ? await write(session, rows, { icon, color })
      : (await createCategory(session, { ...category, icon, color })).error;
  return error === null ? done("Zapisano zmiany") : fail(error);
}

export async function updateCategory(
  session: ServerSession,
  value: unknown,
  { name, type, icon, color }: CategoryInput
): Promise<Outcome<string>> {
  const known = await loadCategories(session);
  if (known.error) return fail(known.error);
  const category = findOwn(known.categories, value);
  if (!category) return fail(NOT_FOUND);

  // Stary duplikat nazwy nie może blokować zmiany samej ikony.
  if (!sameCategory(category, { name, type })) {
    const wrongName = nameError(known.categories, { name, type });
    if (wrongName) {
      return fail(`${wrongName} Żeby je połączyć, usuń tę i przenieś jej wpisy do tamtej.`);
    }
  }
  if (type !== category.type) {
    const usage = await loadUsage(session);
    if (usage.error !== null) return usage;
    // Zmiana typu zamieniłaby wydatki w przychody i zmieniła salda.
    if (usage.value.some((row) => row.category_id === category.id && isUsed(row))) {
      return fail("Ta kategoria ma już wpisy albo stałe płatności, więc nie da się zmienić jej rodzaju.");
    }
  }

  const error = await write(session, [category], {
    name,
    type,
    icon,
    color,
    // Limit mają tylko wydatki.
    ...(type === "przychod" && { monthly_limit: null }),
  });
  return error === null ? done("Zapisano zmiany") : fail(error);
}

/** `into` – kategoria, do której przejdą wpisy i stałe płatności; null, gdy nic w niej nie ma. */
export async function removeCategory(
  session: ServerSession,
  value: unknown,
  into: unknown
): Promise<Outcome<string>> {
  const known = await loadCategories(session);
  if (known.error) return fail(known.error);
  const category = findOwn(known.categories, value);
  if (!category) return fail(NOT_FOUND);

  let target: Category | null = null;
  if (into !== null) {
    const chosen = moveTargets(known.categories, { value: userValue(category), category }).find(
      (option) => option.value === into
    );
    if (!chosen) return fail("Wybierz, dokąd przenieść wpisy z tej kategorii.");
    const saved = await resolveCategory(session, known.categories, {
      categoryValue: chosen.value,
      type: category.type,
    });
    if (saved.error !== null) return saved;
    target = saved.value;
  }

  const { data, error } = await session.supabase.rpc("remove_category", {
    p_id: category.id,
    p_into: target?.id ?? null,
  });
  if (error) {
    return fail(
      errorMessage(error, {
        "23503":
          "W tej kategorii pojawiły się wpisy albo stałe płatności. Odśwież stronę i wybierz, dokąd je przenieść.",
      })
    );
  }
  if (data !== true) return fail(NOT_FOUND);
  const removed = `Usunięto kategorię ${category.name}`;
  // Mogły przejść same wpisy, same stałe płatności albo jedno i drugie.
  return done(target ? `${removed}. Wszystko z niej jest teraz w kategorii ${target.name}.` : removed);
}
