import "server-only";

import { toGrosze, type Id } from "@/lib/budget";
import { errorMessage } from "@/lib/errors";
import type {
  FriendTransfer,
  FriendTransferKind,
  FriendTransferStatus,
} from "@/lib/friend-transfers";
import type { Friend } from "@/lib/friends";
import type { Inbox } from "@/lib/notifications";
import { fetchAllPages } from "@/lib/paging";
import { loadFriends } from "@/lib/server/friends";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";

// Czytanie przelewów i próśb między znajomymi. Decyzje: lib/server/friend-decisions.ts.

const COLUMNS =
  "id, sender_id, receiver_id, kind, status, amount, title, date, expense_date, changed_at";

/** Sprawa zniknęła albo druga osoba zdążyła ją zmienić. */
export const STALE =
  "Ta sprawa zmieniła się w międzyczasie. Odśwież stronę i sprawdź ją jeszcze raz.";

interface TransferRow {
  id: Id;
  sender_id: Id;
  receiver_id: Id;
  kind: FriendTransferKind;
  status: FriendTransferStatus;
  amount: number;
  title: string;
  date: string | null;
  expense_date: string | null;
  changed_at: string;
}

function toTransfer(row: TransferRow, me: Id, friends: Friend[]): FriendTransfer {
  const outgoing = row.sender_id === me;
  const friendId = outgoing ? row.receiver_id : row.sender_id;
  return {
    id: row.id,
    friendId,
    friend: friends.find(({ id }) => id === friendId)?.name ?? "?",
    outgoing,
    kind: row.kind,
    status: row.status,
    amount: toGrosze(row.amount),
    title: row.title,
    date: row.date,
    expenseDate: row.expense_date,
    changedAt: row.changed_at,
  };
}

// RLS i tak pokazuje tylko moje; warunek pozwala bazie użyć indeksów.
const myTransfers = ({ supabase, user }: ServerSession) =>
  supabase
    .from("friend_transfers")
    .select(COLUMNS)
    .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`);

export interface InboxResult extends Inbox {
  error: string | null;
}

/** Znajomi i niezamknięte sprawy: do powiadomień i widoku Znajomi. */
export async function loadInbox(session: ServerSession): Promise<InboxResult> {
  const [{ error, friends }, open] = await Promise.all([
    loadFriends(session),
    fetchAllPages<TransferRow>((from, to) =>
      myTransfers(session)
        .neq("status", "przyjety")
        .order("changed_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
  ]);
  const failure = error ?? open.error;
  if (failure) return { error: failure, friends: [], transfers: [] };
  return {
    error: null,
    friends,
    transfers: open.rows.map((row) => toTransfer(row, session.user.id, friends)),
  };
}

export interface FriendTransfersResult {
  error: string | null;
  transfers: FriendTransfer[];
}

/** Ostatnie przyjęte przelewy, od najnowszych. */
export async function loadAccepted(
  session: ServerSession,
  limit: number
): Promise<FriendTransfersResult> {
  const [{ error, friends }, accepted] = await Promise.all([
    loadFriends(session),
    myTransfers(session)
      .eq("status", "przyjety")
      .order("date", { ascending: false })
      .order("changed_at", { ascending: false })
      .limit(limit),
  ]);
  const failure = error ?? (accepted.error && errorMessage(accepted.error));
  if (failure) return { error: failure, transfers: [] };
  const rows = (accepted.data ?? []) as TransferRow[];
  return { error: null, transfers: rows.map((row) => toTransfer(row, session.user.id, friends)) };
}

/** Jedna sprawa, także zamknięta. */
export async function findTransfer(session: ServerSession, id: Id): Promise<Outcome<FriendTransfer>> {
  const [{ error, friends }, found] = await Promise.all([
    loadFriends(session),
    myTransfers(session).eq("id", id).maybeSingle(),
  ]);
  if (error) return fail(error);
  if (found.error) return fail(errorMessage(found.error));
  if (!found.data) return fail(STALE);
  return done(toTransfer(found.data as TransferRow, session.user.id, friends));
}
