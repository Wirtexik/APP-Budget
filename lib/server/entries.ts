import "server-only";

import {
  TRANSACTION_COLUMNS,
  categoryOf,
  toGrosze,
  type Category,
  type CategoryRef,
  type Id,
  type Transaction,
} from "@/lib/budget";
import {
  DEFAULT_CATEGORIES,
  defaultValue,
  existingCategoryValue,
  isPiggyBreak,
  reservedCategoryMessage,
  sameCategory,
  userValue,
  valueForCategory,
} from "@/lib/categories";
import { groupEntries } from "@/lib/entry-groups";
import { newCategoryName, type EntryInput } from "@/lib/entry-input";
import { buildMemory, type EntryDictionary } from "@/lib/entry-memory";
import type { SavedEntry } from "@/lib/entry-message";
import { errorMessage } from "@/lib/errors";
import { loadCategories } from "@/lib/server/history";
import type { ServerSession } from "@/lib/server/session";

type Outcome<T> = { error: string; value: null } | { error: null; value: T };
const fail = (error: string) => ({ error, value: null });
const done = <T>(value: T) => ({ error: null, value });

const NOT_FOUND = "Tego wpisu już nie ma – mógł zostać usunięty w innej karcie.";
const PICK_CATEGORY = "Wybierz kategorię.";

/** Ile ostatnich wpisów przeglądamy, budując pamięć opisów. */
const MEMORY_ROWS = 1000;

// Kategorie i pamięć opisów dla okna wpisu i Ctrl K.
export async function loadDictionary(session: ServerSession): Promise<Outcome<EntryDictionary>> {
  const [{ error, categories }, rows] = await Promise.all([
    loadCategories(session),
    session.supabase
      .from("transactions")
      .select("description, category_id")
      .eq("user_id", session.user.id)
      .not("description", "is", null)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(MEMORY_ROWS),
  ]);
  if (error) return fail(error);
  if (rows.error) return fail(errorMessage(rows.error));
  const byId = new Map(categories.map((c) => [c.id, c]));
  return done({ categories, memory: buildMemory(rows.data ?? [], byId) });
}

async function createCategory(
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

// Kategoria wybrana w formularzu. Domyślna powstaje w bazie przy pierwszym
// użyciu, nowa – jeśli takiej jeszcze nie ma.
async function resolveCategory(
  session: ServerSession,
  categories: Category[],
  { categoryValue, type }: EntryInput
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

// Wpis razem z takimi samymi z tego dnia – do komunikatu „to już 4. raz”.
async function describeSaved(
  { supabase, user }: ServerSession,
  id: Id,
  date: string,
  categories: Category[]
): Promise<SavedEntry | null> {
  const { data } = await supabase
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("user_id", user.id)
    .eq("date", date);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const group = groupEntries((data ?? []) as Transaction[], byId, true).find((g) =>
    g.entries.some((t) => t.id === id)
  );
  const entry = group?.entries.find((t) => t.id === id);
  const category = entry && categoryOf(entry, byId);
  if (!group || !entry || !category) return null;
  return {
    title: entry.description ?? category.name,
    type: category.type,
    date,
    amount: toGrosze(entry.amount),
    count: group.entries.length,
    total: group.total,
  };
}

export async function addEntry(
  session: ServerSession,
  input: EntryInput
): Promise<Outcome<SavedEntry | null>> {
  const { error, categories } = await loadCategories(session);
  if (error) return fail(error);
  const category = await resolveCategory(session, categories, input);
  if (category.error !== null) return category;

  const saved = await session.supabase
    .from("transactions")
    .insert({
      user_id: session.user.id,
      amount: input.amount,
      date: input.date,
      description: input.description,
      category_id: category.value.id,
    })
    .select("id")
    .single();
  if (saved.error) return fail(errorMessage(saved.error));

  const known = categories.some((c) => c.id === category.value.id)
    ? categories
    : [...categories, category.value];
  return done(await describeSaved(session, saved.data.id as Id, input.date, known));
}

export async function updateEntry(
  session: ServerSession,
  id: Id,
  input: EntryInput
): Promise<Outcome<null>> {
  const { supabase, user } = session;
  const [{ error, categories }, current] = await Promise.all([
    loadCategories(session),
    supabase.from("transactions").select("category_id").eq("id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (error) return fail(error);
  if (current.error) return fail(errorMessage(current.error));
  if (!current.data) return fail(NOT_FOUND);

  const beforeId = current.data.category_id as Id | null;
  const before = categories.find((c) => c.id === beforeId);
  if (isPiggyBreak(before)) return fail("Rozbicie skarbonki można tylko usunąć.");

  // Niezmieniona kategoria zostaje przy swoim wierszu: w bazie mogą być stare
  // duplikaty, a nazwa domyślnej mogłaby wskazać inny.
  const category =
    before && valueForCategory(before) === input.categoryValue && before.type === input.type
      ? done(before)
      : await resolveCategory(session, categories, input);
  if (category.error !== null) return category;

  const saved = await supabase
    .from("transactions")
    .update({
      amount: input.amount,
      date: input.date,
      description: input.description,
      category_id: category.value.id,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (saved.error) return fail(errorMessage(saved.error));
  // Przy braku uprawnień (RLS) baza nie zgłasza błędu, tylko zmienia 0 wierszy.
  return saved.data.length ? done(null) : fail(NOT_FOUND);
}

export async function removeEntry(
  { supabase, user }: ServerSession,
  id: Id
): Promise<Outcome<null>> {
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error));
  return data.length ? done(null) : fail(NOT_FOUND);
}
