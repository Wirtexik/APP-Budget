import "server-only";

import type { Entry, Id } from "@/lib/budget";
import type { FriendLink, FriendTransferStatus } from "@/lib/friend-transfers";
import { fetchByIds } from "@/lib/paging";
import { loadFriends } from "@/lib/server/friends";
import type { ServerSession } from "@/lib/server/session";

interface TransferRow {
  id: Id;
  sender_id: Id;
  receiver_id: Id;
  status: FriendTransferStatus;
}

export interface FriendLinksResult {
  error: string | null;
  links: Map<Id, FriendLink>;
}

/** Z kim i na jakim etapie są przelewy o podanych id. */
export async function loadFriendLinks(
  session: ServerSession,
  ids: (Id | null)[]
): Promise<FriendLinksResult> {
  const wanted = ids.filter((id) => id !== null);
  if (wanted.length === 0) return { error: null, links: new Map() };

  const { supabase, user } = session;
  const [known, transfers] = await Promise.all([
    loadFriends(session),
    fetchByIds<TransferRow>(wanted, (part) =>
      supabase.from("friend_transfers").select("id, sender_id, receiver_id, status").in("id", part)
    ),
  ]);
  const error = known.error ?? transfers.error;
  if (error) return { error, links: new Map() };

  const nameOf = new Map(known.friends.map(({ id, name }) => [id, name]));
  return {
    error: null,
    links: new Map(
      transfers.rows.map(({ id, sender_id, receiver_id, status }) => {
        const outgoing = sender_id === user.id;
        const friend = nameOf.get(outgoing ? receiver_id : sender_id) ?? "?";
        return [id, { friend, outgoing, status }];
      })
    ),
  };
}

/** Dopisuje do wpisów, z kim jest ich przelew. */
export async function withFriendLinks(
  session: ServerSession,
  entries: Entry[]
): Promise<{ error: string | null; entries: Entry[] }> {
  const { error, links } = await loadFriendLinks(
    session,
    entries.map((entry) => entry.friend_transfer_id)
  );
  if (error || links.size === 0) return { error, entries };
  return {
    error: null,
    entries: entries.map((entry) => {
      const friend = entry.friend_transfer_id && links.get(entry.friend_transfer_id);
      return friend ? { ...entry, friend } : entry;
    }),
  };
}
