import "server-only";

import { findAccount, type Account } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import {
  entryMovement,
  refundMovement,
  settle,
  type BalanceAnswer,
  type BalanceQuestion,
  type Movement,
} from "@/lib/balance-question";
import {
  ENTRY_COLUMNS,
  categoryOf,
  fromGrosze,
  toGrosze,
  type Category,
  type Entry,
  type Id,
} from "@/lib/budget";
import { isPiggyBreak, isSaving, labelForValue, valueForCategory } from "@/lib/categories";
import { groupEntries } from "@/lib/entry-groups";
import { linkedEntryError, newCategoryName, type EntryInput } from "@/lib/entry-input";
import { buildMemory, type EntryDictionary } from "@/lib/entry-memory";
import { savedMessage, unchangedNote, type SavedEntry } from "@/lib/entry-message";
import { errorMessage, type ErrorOverrides } from "@/lib/errors";
import { openGoals } from "@/lib/goals";
import { money, signedMoney } from "@/lib/money";
import { fetchAllPages } from "@/lib/paging";
import { loadAccounts, loadBalances } from "@/lib/server/accounts";
import { loadCategories, resolveCategory } from "@/lib/server/categories";
import { withFriendLinks } from "@/lib/server/friend-links";
import { loadGoals } from "@/lib/server/goals";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import { refundsOf } from "@/lib/server/refunds";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";

const NOT_FOUND = "Tego wpisu już nie ma albo zmienił się w innej karcie. Odśwież stronę.";
const SAVE_ERRORS: ErrorOverrides = {
  "23503": "Wybrane konto albo kategoria już nie istnieje. Odśwież stronę i wybierz ponownie.",
};

/** Całe wpisy z podanych dni (oba włącznie), od najnowszych, razem z nazwą znajomego. */
export async function loadEntries(
  session: ServerSession,
  first: string,
  last: string
): Promise<{ error: string | null; entries: Entry[] }> {
  const { supabase, user } = session;
  const { error, rows } = await fetchAllPages<Entry>((from, to) =>
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("user_id", user.id)
      .gte("date", first)
      .lte("date", last)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to)
  );
  return error ? { error, entries: [] } : withFriendLinks(session, rows);
}

/** Ile ostatnich wpisów przeglądamy, budując pamięć opisów. */
const MEMORY_ROWS = 1000;

// Kategorie, konta, cele i pamięć opisów dla okien i Ctrl K.
export async function loadDictionary(session: ServerSession): Promise<Outcome<EntryDictionary>> {
  const [{ error, categories }, { accounts }, { goals }, rows] = await Promise.all([
    loadCategories(session),
    loadAccounts(session),
    loadGoals(session, warsawToday()),
    session.supabase
      .from("transactions")
      .select("description, category_id")
      .eq("user_id", session.user.id)
      .not("description", "is", null)
      // Opłaty za transfer mają stały opis, którego nikt nie wpisuje.
      .is("transfer_id", null)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(MEMORY_ROWS),
  ]);
  if (error) return fail(error);
  if (rows.error) return fail(errorMessage(rows.error));
  const byId = new Map(categories.map((c) => [c.id, c]));
  return done({
    categories,
    accounts,
    goals: openGoals(goals),
    memory: buildMemory(rows.data ?? [], byId),
  });
}

/** „Do skarbonki: 50,00 zł. Jest w niej 350,00 zł.” */
async function describeDeposit(session: ServerSession, amount: number) {
  const { piggy } = await loadGoals(session, warsawToday());
  const inside = piggy ? `. Jest w niej ${money(toGrosze(piggy.current.amount))}` : "";
  return `Do skarbonki: ${money(amount)}${inside}`;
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
    .select(ENTRY_COLUMNS)
    .eq("user_id", user.id)
    .eq("date", date);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const group = groupEntries((data ?? []) as Entry[], byId, true).find((g) =>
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

// Konto zapisujemy zawsze wprost, także główne. Puste zostaje tylko we wpisach spoza
// wersji 2.0.
const accountColumn = (account: Account | undefined) =>
  account ? { account_id: account.id } : {};

// W formularzu jest kwota zapłacona, także wtedy, gdy część już wróciła.
const inputMovement = ({ amount, date, accountId, type }: EntryInput) =>
  entryMovement({ amount, refunded: 0, date, account_id: accountId }, type);

/** „Kawa, −14,50 zł” – o czym mówi pytanie o saldo. */
const subjectOf = (title: string, movement: Movement) =>
  `${title || "Wpis bez opisu"}, ${signedMoney(movement[0]?.amount ?? 0)}`;

const ask = (subject: string, choices: BalanceQuestion["choices"]) =>
  done<SaveResult>({ state: "question", question: { kind: "entry", subject, choices } });

export async function addEntry(
  session: ServerSession,
  input: EntryInput,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const [{ error, categories }, balances] = await Promise.all([
    loadCategories(session),
    loadBalances(session),
  ]);
  const unavailable = error ?? balances.error;
  if (unavailable) return fail(unavailable);

  const { accounts } = balances;
  const today = warsawToday();
  const after = inputMovement(input);
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    before: [],
    after,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const label = newCategoryName(input.categoryValue) ?? labelForValue(input.categoryValue, categories);
    return ask(subjectOf(input.description ?? label, after), open);
  }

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
      moment: moments[0] ?? null,
      ...accountColumn(findAccount(accounts, input.accountId)),
    })
    .select("id")
    .single();
  if (saved.error) return fail(errorMessage(saved.error, SAVE_ERRORS));

  const known = categories.some((c) => c.id === category.value.id)
    ? categories
    : [...categories, category.value];
  const describe = async () => {
    if (isSaving(category.value)) return describeDeposit(session, toGrosze(input.amount));
    const entry = await describeSaved(session, saved.data.id as Id, input.date, known);
    return entry ? savedMessage(entry, today) : "Dodano wpis";
  };
  const [warning, message] = await Promise.all([correctBalances(session, corrections), describe()]);
  return done({
    state: "saved",
    message,
    note: warning ?? unchangedNote(outcomes, { before: [], after }, today),
  });
}

// Wpis przed zmianą albo usunięciem, razem z tym, co potrzebne do policzenia sald.
async function loadCurrent(session: ServerSession, id: Id) {
  const { supabase, user } = session;
  const [{ error, categories }, balances, current] = await Promise.all([
    loadCategories(session),
    loadBalances(session),
    supabase
      .from("transactions")
      .select(ENTRY_COLUMNS)
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  const unavailable = error ?? balances.error;
  if (unavailable) return fail(unavailable);
  if (current.error) return fail(errorMessage(current.error));
  if (!current.data) return fail(NOT_FOUND);
  const entry = current.data as Entry;
  const category = categories.find((c) => c.id === entry.category_id);
  return done({ entry, category, categories, accounts: balances.accounts });
}

export async function updateEntry(
  session: ServerSession,
  id: Id,
  input: EntryInput,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { supabase, user } = session;
  const current = await loadCurrent(session, id);
  if (current.error !== null) return current;
  const { entry, category: before, categories, accounts } = current.value;
  if (isPiggyBreak(before)) return fail("Rozbicie skarbonki można tylko usunąć.");

  const today = warsawToday();
  const locked = linkedEntryError(entry, before?.type, input, today);
  if (locked) return fail(locked);
  const movement = { before: entryMovement(entry, before?.type), after: inputMovement(input) };
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const label = newCategoryName(input.categoryValue) ?? labelForValue(input.categoryValue, categories);
    return ask(subjectOf(input.description ?? label, movement.after), open);
  }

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
      amount: fromGrosze(toGrosze(input.amount) - toGrosze(entry.refunded)),
      date: input.date,
      description: input.description,
      category_id: category.value.id,
      ...(moments[0] !== undefined && { moment: moments[0] }),
      ...accountColumn(findAccount(accounts, input.accountId)),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    // Zwrot przyjęty w tej samej chwili zmienił koszt, więc ta kwota byłaby zła.
    .eq("refunded", entry.refunded)
    .select("id");
  if (saved.error) return fail(errorMessage(saved.error, SAVE_ERRORS));
  // Przy braku uprawnień (RLS) baza nie zgłasza błędu, tylko zmienia 0 wierszy.
  if (!saved.data.length) return fail(NOT_FOUND);
  return done({
    state: "saved",
    message: "Zapisano zmiany",
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}

export async function removeEntry(
  session: ServerSession,
  id: Id,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const { supabase, user } = session;
  const current = await loadCurrent(session, id);
  if (current.error !== null) return current;
  const { entry, category, accounts } = current.value;
  const refunds = toGrosze(entry.refunded) > 0 ? await refundsOf(session, id) : done([]);
  if (refunds.error !== null) return refunds;

  const today = warsawToday();
  const paid = entryMovement(entry, category?.type);
  const movement = { before: [...paid, ...refunds.value.flatMap(refundMovement)], after: [] };
  const { open, outcomes, corrections } = settle({
    accounts,
    ...movement,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const title = entry.description ?? category?.name ?? "";
    return ask(subjectOf(title, paid), open);
  }

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fail(errorMessage(error));
  if (!data.length) return fail(NOT_FOUND);
  return done({
    state: "saved",
    message: "Usunięto wpis",
    note: (await correctBalances(session, corrections)) ?? unchangedNote(outcomes, movement, today),
  });
}
