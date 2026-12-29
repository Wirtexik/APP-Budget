import "server-only";

import { monthStart } from "@/lib/dashboard";
import { errorMessage } from "@/lib/errors";
import { monthSavings } from "@/lib/goals";
import { limitStatuses } from "@/lib/limits";
import { noticesOf, type UserNotice } from "@/lib/notices";
import { HINT_PATTERN } from "@/lib/recurring-hints";
import { loadCategories } from "@/lib/server/categories";
import { loadFlows, loadPayments } from "@/lib/server/dashboard";
import { loadGoals } from "@/lib/server/goals";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

/** Najdłużej aktualne jest powiadomienie o limicie: do końca miesiąca. */
const KEEP_DAYS = 60;

export async function loadNotices(session: ServerSession): Promise<Outcome<UserNotice[]>> {
  const { supabase, user } = session;
  const today = warsawToday();
  const [known, flows, upcoming, saved, seen] = await Promise.all([
    loadCategories(session),
    loadFlows(session, today, monthStart(today)),
    loadPayments(session, today),
    loadGoals(session, today),
    supabase.from("seen_notices").select("key").eq("user_id", user.id),
  ]);
  const error =
    known.error ??
    flows.error ??
    upcoming.error ??
    saved.error ??
    (seen.error ? errorMessage(seen.error) : null);
  if (error) return fail(error);

  const { goals, changes } = saved;
  const { paidIn } = monthSavings(changes, today);
  const limits = limitStatuses(known.categories, flows.rows, [], paidIn, today);
  const read = new Set((seen.data as { key: string }[]).map(({ key }) => key));
  return done(
    noticesOf({ limits, payments: upcoming.payments, goals, changes, today }).map((notice) => ({
      ...notice,
      unread: !read.has(notice.key),
    }))
  );
}

/** Zapamiętuje przeczytane i sprząta dawno nieaktualne. Błąd nic nie psuje: licznik wróci. */
export async function markSeen({ supabase, user }: ServerSession, keys: string[]): Promise<void> {
  const old = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
  await Promise.all([
    supabase
      .from("seen_notices")
      .upsert(
        keys.map((key) => ({ user_id: user.id, key })),
        { onConflict: "user_id,key", ignoreDuplicates: true }
      ),
    // „Nie podpowiadaj” ze Stałych płatności zostaje na zawsze.
    supabase
      .from("seen_notices")
      .delete()
      .eq("user_id", user.id)
      .lt("seen_at", old)
      .not("key", "like", HINT_PATTERN),
  ]);
}
