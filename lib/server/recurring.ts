import "server-only";

import { cache } from "react";

import { findAccount } from "@/lib/accounts";
import type { SaveResult } from "@/lib/action-result";
import { entryMovement, settle, type BalanceAnswer } from "@/lib/balance-question";
import { ENTRY_COLUMNS, shiftDay, toGrosze, type Entry, type Id } from "@/lib/budget";
import { valueForCategory } from "@/lib/categories";
import { unchangedNote } from "@/lib/entry-message";
import { errorMessage, type ErrorOverrides } from "@/lib/errors";
import { shortMoney, signedMoney } from "@/lib/money";
import { fetchAllPages } from "@/lib/paging";
import type { UpcomingOccurrence } from "@/lib/recurring";
import {
  HINT_DAYS,
  HINT_PATTERN,
  findHints,
  hintKey,
  type RepeatRow,
  type RuleHint,
} from "@/lib/recurring-hints";
import type { PayInput, RuleInput } from "@/lib/recurring-input";
import { RULE_COLUMNS, ruleTitle, termLabel, yearAhead, type Rule } from "@/lib/recurring-plan";
import { loadAccounts, loadBalances } from "@/lib/server/accounts";
import { loadCategories, resolveCategory } from "@/lib/server/categories";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { correctBalances } from "@/lib/server/settlement";
import { warsawToday } from "@/lib/today";

// Stałe płatności. Harmonogram i wykonywanie są w bazie: trigger liczy następny termin,
// a `materialize_recurring` zamienia należne terminy na wpisy.

const NOT_FOUND = "Tej stałej płatności już nie ma. Odśwież stronę.";
const TERM_GONE = "Ten termin jest już zapisany albo się zmienił. Odśwież stronę.";
const ACCOUNT_GONE = "Wybrane konto już nie istnieje. Odśwież stronę i wybierz ponownie.";
const RULE_ERRORS: ErrorOverrides = {
  "23503": "Wybrane konto albo kategoria już nie istnieje. Odśwież stronę i wybierz ponownie.",
  "23514": "Niepoprawne dane. Sprawdź kwotę i daty.",
};

/** Komunikat po zapisie i drugie zdanie pod nim. */
export interface RuleSaved {
  message: string;
  note: string | null;
}

export interface RulesResult {
  error: string | null;
  rules: Rule[];
  /** Terminy trwających zleceń na 12 miesięcy naprzód. */
  occurrences: UpcomingOccurrence[];
}

// `cache`: w jednym żądaniu pyta o nie i widok, i jego nagłówek.
export const loadRules = cache(
  async ({ supabase, user }: ServerSession, today: string): Promise<RulesResult> => {
    const [rules, ahead] = await Promise.all([
      supabase
        .from("recurring_rules")
        .select(RULE_COLUMNS)
        .eq("user_id", user.id)
        .order("created_at")
        .order("id"),
      // Codzienne zlecenie to 365 terminów, więc kilka przekroczyłoby limit jednego zapytania.
      fetchAllPages<UpcomingOccurrence>((from, to) =>
        supabase
          .rpc("upcoming_recurring", { p_until: yearAhead(today) })
          .order("occurs_on")
          .order("rule_id")
          .range(from, to)
      ),
    ]);
    const error = rules.error ? errorMessage(rules.error) : ahead.error;
    if (error) return { error, rules: [], occurrences: [] };
    return { error: null, rules: (rules.data ?? []) as Rule[], occurrences: ahead.rows };
  }
);

export async function findRule(
  { supabase, user }: ServerSession,
  id: Id
): Promise<Outcome<Rule>> {
  const { data, error } = await supabase
    .from("recurring_rules")
    .select(RULE_COLUMNS)
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return fail(errorMessage(error));
  return data ? done(data as Rule) : fail(NOT_FOUND);
}

// Termin przypadający dziś od razu staje się wpisem. Błąd niczego nie gubi: to samo zrobi
// następne otwarcie aplikacji albo nocne zadanie w bazie. Zwraca drugie zdanie komunikatu.
async function runDue({ supabase }: ServerSession, next: string | null, today: string) {
  if (next === null) return null;
  const date = next.slice(0, 10);
  if (date > today) return `Najbliższy termin: ${termLabel(date, today)}.`;
  const { error } = await supabase.rpc("materialize_recurring");
  return error ? null : "Dzisiejszy wpis już powstał.";
}

/** `rule` – zmieniane zlecenie; null = nowe. */
export async function saveRule(
  session: ServerSession,
  rule: Rule | null,
  input: RuleInput
): Promise<Outcome<RuleSaved>> {
  const { supabase, user } = session;
  const [{ error, categories }, known] = await Promise.all([
    loadCategories(session),
    loadAccounts(session),
  ]);
  const unavailable = error ?? known.error;
  if (unavailable) return fail(unavailable);
  const account = findAccount(known.accounts, input.accountId);
  if (!account) return fail(ACCOUNT_GONE);

  // Niezmieniona kategoria zostaje przy swoim wierszu, jak przy zmianie wpisu: w bazie mogą
  // być stare duplikaty tej samej nazwy.
  const before = categories.find((c) => c.id === rule?.category_id);
  const category =
    before && valueForCategory(before) === input.categoryValue && before.type === input.type
      ? done(before)
      : await resolveCategory(session, categories, input);
  if (category.error !== null) return category;

  const columns = { ...input.payload, category_id: category.value.id, account_id: account.id };
  const table = supabase.from("recurring_rules");
  const saved = rule
    ? await table.update(columns).eq("id", rule.id).eq("user_id", user.id).select("next_run_date").maybeSingle()
    : await table.insert({ ...columns, user_id: user.id }).select("next_run_date").single();
  if (saved.error) return fail(errorMessage(saved.error, RULE_ERRORS));
  // Przy braku uprawnień (RLS) baza nie zgłasza błędu, tylko zmienia 0 wierszy.
  if (!saved.data) return fail(NOT_FOUND);

  const today = warsawToday();
  const next = saved.data.next_run_date as string | null;
  const title = ruleTitle(input.payload.description, category.value);
  return done({
    message: rule
      ? "Zapisano zmiany"
      : `Dodano ${input.type === "przychod" ? "stały wpływ" : "stałą płatność"}: ${title}`,
    note: rule && !rule.is_active ? null : await runDue(session, next, today),
  });
}

/** Dalej wstecz wpis nie pomoże już rozpoznać, o którą płatność chodzi. */
const RECENT_DAYS = 45;

/** Ostatni wpis każdej stałej płatności. To tylko pomoc w oknie, więc błąd ją po prostu chowa. */
export async function loadLastEntries(
  { supabase, user }: ServerSession,
  today: string
): Promise<Map<Id, Entry>> {
  const { data } = await supabase
    .from("transactions")
    .select(ENTRY_COLUMNS)
    .eq("user_id", user.id)
    .not("recurring_rule_id", "is", null)
    .gte("date", shiftDay(today, -RECENT_DAYS))
    .order("date")
    .order("id");
  // Późniejszy wpis nadpisuje wcześniejszy.
  return new Map(
    ((data ?? []) as Entry[]).flatMap((entry) =>
      entry.recurring_rule_id ? [[entry.recurring_rule_id, entry] as const] : []
    )
  );
}

/**
 * „Zapłacone”: najbliższy termin z prawdziwym dniem. Wpis powstaje od razu, a zlecenie
 * przechodzi do następnego terminu, więc w dniu tego drugi już nie powstanie.
 */
export async function payRule(
  session: ServerSession,
  id: Id,
  input: PayInput,
  answer: BalanceAnswer
): Promise<Outcome<SaveResult>> {
  const [rule, { error, categories }, balances] = await Promise.all([
    findRule(session, id),
    loadCategories(session),
    loadBalances(session),
  ]);
  if (rule.error !== null) return rule;
  const unavailable = error ?? balances.error;
  if (unavailable) return fail(unavailable);
  const { accounts } = balances;
  const account = findAccount(accounts, input.accountId);
  if (!account) return fail(ACCOUNT_GONE);

  const today = warsawToday();
  const category = categories.find((c) => c.id === rule.value.category_id);
  const title = ruleTitle(rule.value.description, category);
  const { amount, date } = input;
  const after = entryMovement({ amount, refunded: 0, date, account_id: account.id }, category?.type);
  const { open, outcomes, corrections, moments } = settle({
    accounts,
    before: [],
    after,
    today,
    now: new Date(),
    answer,
  });
  if (open.length > 0) {
    const subject = `${title}, ${signedMoney(after[0]?.amount ?? 0)}`;
    return done({ state: "question", question: { kind: "entry", subject, choices: open } });
  }

  const paid = await session.supabase.rpc("pay_recurring", {
    p_rule: id,
    p_term: input.term,
    p_date: date,
    p_amount: amount,
    p_account: account.id,
    p_moment: moments[0] ?? null,
  });
  if (paid.error) return fail(errorMessage(paid.error, RULE_ERRORS));
  // Druga karta, telefon albo nocne zadanie były szybsze; baza nic wtedy nie zapisuje.
  const [saved] = (paid.data ?? []) as { next_date: string | null }[];
  if (!saved) return fail(TERM_GONE);
  return done({
    state: "saved",
    message: `${date > today ? "Zaplanowano" : "Zapisano"}: ${title}, ${shortMoney(toGrosze(amount))}`,
    note:
      (await correctBalances(session, corrections)) ??
      unchangedNote(outcomes, { before: [], after }, today) ??
      (saved.next_date
        ? `Następny termin: ${termLabel(saved.next_date.slice(0, 10), today)}.`
        : "To był ostatni termin."),
  });
}

/** Wstrzymanie albo wznowienie. Terminy z czasu przerwy baza pomija. */
export async function setRuleActive(
  session: ServerSession,
  id: Id,
  active: boolean
): Promise<Outcome<RuleSaved>> {
  const { supabase, user } = session;
  const [{ categories }, saved] = await Promise.all([
    loadCategories(session),
    supabase
      .from("recurring_rules")
      .update({ is_active: active })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("description, category_id, next_run_date")
      .maybeSingle(),
  ]);
  if (saved.error) return fail(errorMessage(saved.error, RULE_ERRORS));
  if (!saved.data) return fail(NOT_FOUND);

  const { description, category_id, next_run_date } = saved.data as Pick<
    Rule,
    "description" | "category_id" | "next_run_date"
  >;
  const title = ruleTitle(description, categories.find((c) => c.id === category_id));
  return done({
    message: `${active ? "Wznowiono" : "Wstrzymano"}: ${title}`,
    note: active
      ? await runDue(session, next_run_date, warsawToday())
      : "Do wznowienia nie powstaną nowe wpisy.",
  });
}

/** „Nie podpowiadaj”. */
export async function hideHint(
  { supabase, user }: ServerSession,
  key: string
): Promise<Outcome<string>> {
  const { error } = await supabase
    .from("seen_notices")
    .upsert({ user_id: user.id, key }, { onConflict: "user_id,key", ignoreDuplicates: true });
  return error ? fail(errorMessage(error)) : done("Ta płatność nie będzie już podpowiadana");
}

export async function removeRule(session: ServerSession, id: Id): Promise<Outcome<RuleSaved>> {
  const { supabase, user } = session;
  const [{ categories }, removed] = await Promise.all([
    loadCategories(session),
    supabase
      .from("recurring_rules")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("description, category_id")
      .maybeSingle(),
  ]);
  if (removed.error) return fail(errorMessage(removed.error));
  if (!removed.data) return fail(NOT_FOUND);

  const { description, category_id } = removed.data as Pick<Rule, "description" | "category_id">;
  const category = categories.find((c) => c.id === category_id);
  const title = ruleTitle(description, category);
  // Wpisy z usuniętego zlecenia wyglądają jak powtarzane ręcznie, więc bez tego aplikacja od
  // razu podpowiadałaby to, co użytkownik właśnie usunął.
  if (category) await hideHint(session, hintKey(category.type, title));
  return done({ message: `Usunięto: ${title}`, note: "Zapisane wpisy zostają." });
}

/** Podpowiedzi to dodatek: gdy czegoś nie uda się pobrać, po prostu ich nie ma. */
export async function loadHints(session: ServerSession, today: string): Promise<RuleHint[]> {
  const { supabase, user } = session;
  const [known, { error, rules }, hidden, rows] = await Promise.all([
    loadCategories(session),
    loadRules(session, today),
    supabase.from("seen_notices").select("key").eq("user_id", user.id).like("key", HINT_PATTERN),
    fetchAllPages<RepeatRow>((from, to) =>
      supabase
        .from("transactions")
        .select("amount, refunded, date, description, category_id, account_id")
        .eq("user_id", user.id)
        .is("recurring_rule_id", null)
        .is("transfer_id", null)
        .is("friend_transfer_id", null)
        .gte("date", shiftDay(today, -HINT_DAYS))
        .lte("date", today)
        .order("date")
        .order("id")
        .range(from, to)
    ),
  ]);
  if (known.error ?? error ?? hidden.error ?? rows.error) return [];
  return findHints(
    rows.rows,
    rules,
    new Map(known.categories.map((c) => [c.id, c])),
    new Set((hidden.data as { key: string }[]).map(({ key }) => key)),
    today
  );
}
