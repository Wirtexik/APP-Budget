import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import {
  findAccount,
  includesAccount,
  totalChanges,
  visibleAccounts,
  type Account,
  type EntryFlow,
} from "@/lib/accounts";
import { ENTRY_COLUMNS, shiftDay, type Category, type Entry, type Id } from "@/lib/budget";
import {
  calendarDays,
  calendarQuery,
  monthGrid,
  termFlow,
  termRows,
  type CalendarDay,
} from "@/lib/calendar";
import { groupEntries } from "@/lib/entry-groups";
import { errorMessage } from "@/lib/errors";
import { fetchAllPages } from "@/lib/paging";
import { refundRow } from "@/lib/refunds";
import { readSearchParams, type PageSearchParams } from "@/lib/search-params";
import { loadAccounts, loadBalances } from "@/lib/server/accounts";
import { loadCategories } from "@/lib/server/categories";
import { loadFlows } from "@/lib/server/dashboard";
import { withFriendLinks } from "@/lib/server/friend-links";
import { loadLastEntries, loadRules, type RulesResult } from "@/lib/server/recurring";
import { loadRefunds } from "@/lib/server/refunds";
import { requireSession, type ServerSession } from "@/lib/server/session";
import { loadTransfers } from "@/lib/server/transfers";
import { warsawToday } from "@/lib/today";
import { transferRow } from "@/lib/transfers";
import { MERGE_COOKIE, isMerging } from "@/lib/ui-cookies";

// Dane Kalendarza: wszystko z pokazywanych dni oraz to, co zmienia saldo między nimi
// a dniem dzisiejszym.

export interface CalendarResult {
  error: string | null;
  days: CalendarDay[];
  categories: Category[];
  accounts: Account[];
  /** Wybrane konto; null = wszystkie, także gdy konta z adresu już nie ma. */
  account: Account | null;
  /** Czy jest jakakolwiek stała płatność; w minionym miesiącu nikt o to nie pyta. */
  hasRules: boolean;
  /** Ostatni wpis każdej stałej płatności, dla okna „Zapłacone”. */
  lastEntries: Map<Id, Entry>;
}

async function loadEntries(session: ServerSession, first: string, last: string) {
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

const NOTHING = { error: null, rows: [] as EntryFlow[] };

/** Wpisy spoza siatki, które leżą między nią a dniem dzisiejszym; potrzebne tylko do sald. */
function loadBetween(session: ServerSession, first: string, last: string, today: string) {
  if (last < today) return loadFlows(session, today, shiftDay(last, 1));
  return first > today ? loadFlows(session, shiftDay(first, -1), shiftDay(today, 1)) : NOTHING;
}

/** Dzień pierwszego wpisu na wybranym koncie (null = na dowolnym). */
async function loadFirstDay(session: ServerSession, accountId: Id | null) {
  const { supabase, user } = session;
  let query = supabase.from("transactions").select("date").eq("user_id", user.id);
  if (accountId) {
    const account = findAccount((await loadAccounts(session)).accounts, accountId);
    // Do głównego należą też wpisy bez konta.
    if (account?.is_main) query = query.or(`account_id.is.null,account_id.eq.${account.id}`);
    else if (account) query = query.eq("account_id", account.id);
  }
  const { data, error } = await query.order("date").limit(1);
  const first = (data as { date: string }[] | null)?.[0]?.date.slice(0, 10) ?? null;
  return { error: error ? errorMessage(error) : null, first };
}

const NO_RULES: RulesResult = { error: null, rules: [], occurrences: [] };

// `cache`: w jednym żądaniu pyta o miesiąc i widok, i zdanie w nagłówku.
const loadCalendar = cache(
  async (
    session: ServerSession,
    month: string,
    accountId: Id | null,
    merge: boolean,
    today: string
  ): Promise<CalendarResult> => {
    const dates = monthGrid(month);
    const [first, last] = [dates[0], dates[dates.length - 1]];
    const range = { from: first < today ? first : today, to: last > today ? last : today };
    const past = last < today;

    const [known, balances, own, between, moved, returned, recurring, lastEntries, start] =
      await Promise.all([
        loadCategories(session),
        loadBalances(session),
        loadEntries(session, first, last),
        loadBetween(session, first, last, today),
        loadTransfers(session, range),
        loadRefunds(session, range),
        past ? NO_RULES : loadRules(session, today),
        past ? new Map<Id, Entry>() : loadLastEntries(session, today),
        loadFirstDay(session, accountId),
      ]);
    const { categories } = known;
    const { accounts } = balances;
    const account = (accountId && findAccount(accounts, accountId)) || null;
    const result = {
      categories,
      accounts,
      account,
      hasRules: recurring.rules.length > 0,
      lastEntries,
    };
    const error =
      known.error ??
      balances.error ??
      own.error ??
      between.error ??
      moved.error ??
      returned.error ??
      recurring.error ??
      start.error;
    if (error) return { ...result, error, days: [] };

    const byId = new Map(categories.map((c) => [c.id, c]));
    const counted = account ? accounts.filter(({ id }) => id === account.id) : visibleAccounts(accounts);
    // Bez wybranego konta widać wszystko, także wpisy z kont schowanych; saldo ich nie obejmuje.
    const shows = account ? includesAccount(counted) : () => true;
    const entries = own.entries.filter((entry) => shows(entry.account_id));
    const terms = termRows(recurring.rules, recurring.occurrences, byId, today, last).filter(
      ({ term }) => shows(term.rule.account_id)
    );
    const refunds = returned.refunds.filter((refund) => shows(refund.account_id));
    const transfers = moved.transfers.filter(
      (transfer) => shows(transfer.from_account_id) || shows(transfer.to_account_id)
    );

    const flows = [...entries, ...between.rows, ...terms.map((term) => termFlow(term, today))];
    return {
      ...result,
      error: null,
      days: calendarDays(
        dates,
        [
          ...groupEntries(entries, byId, merge),
          ...terms,
          ...refunds.map(refundRow),
          ...transfers.map(transferRow),
        ],
        {
          today,
          total: counted.reduce((sum, { balance }) => sum + balance, 0),
          changes: totalChanges(flows, transfers, refunds, byId, counted),
          knownFrom: [start.first ?? today, ...counted.map((a) => a.opening_date)].sort()[0],
        }
      ),
    };
  }
);

/** Miesiąc i konto z adresu razem z danymi. */
export async function readCalendar(searchParams: PageSearchParams) {
  const [session, params, store] = await Promise.all([
    requireSession(),
    readSearchParams(searchParams),
    cookies(),
  ]);
  const today = warsawToday();
  const { month, accountId } = calendarQuery(params, today);
  const merge = isMerging(store.get(MERGE_COOKIE)?.value);
  return { month, today, calendar: await loadCalendar(session, month, accountId, merge, today) };
}
