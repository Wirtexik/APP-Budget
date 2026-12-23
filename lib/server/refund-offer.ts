import "server-only";

import { ENTRY_COLUMNS, fromGrosze, shiftDay, type Entry, type Id } from "@/lib/budget";
import { fetchAllPages } from "@/lib/paging";
import { offerExpenses, type RefundOffer } from "@/lib/refunds";
import { loadCategories } from "@/lib/server/categories";
import { findTransfer } from "@/lib/server/friend-transfers";
import type { ServerSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

/** Z ilu dni wstecz są wydatki, których może dotyczyć zwrot. */
const REFUNDABLE_DAYS = 365;

export type RefundOfferResult = RefundOffer & { error: string | null };

const NO_OFFER: RefundOffer = { expenses: [], matched: null };

/** Wydatki, które może obniżyć zwrot czekający na przyjęcie. */
export async function loadRefundOffer(
  session: ServerSession,
  id: Id,
  query: string
): Promise<RefundOfferResult> {
  const { error, value: transfer } = await findTransfer(session, id);
  if (error !== null) return { ...NO_OFFER, error };

  const { supabase, user } = session;
  const today = warsawToday();
  const [known, entries] = await Promise.all([
    loadCategories(session),
    fetchAllPages<Entry>((from, to) =>
      supabase
        .from("transactions")
        .select(ENTRY_COLUMNS)
        .eq("user_id", user.id)
        .gte("amount", fromGrosze(transfer.amount))
        .gte("date", shiftDay(today, -REFUNDABLE_DAYS))
        .lte("date", today)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to)
    ),
  ]);
  const failure = known.error ?? entries.error;
  if (failure) return { ...NO_OFFER, error: failure };
  const categoryById = new Map(known.categories.map((c) => [c.id, c]));
  return { error: null, ...offerExpenses(entries.rows, categoryById, transfer, query) };
}
