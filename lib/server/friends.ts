import "server-only";

import { cache } from "react";

import type { Id } from "@/lib/budget";
import { errorMessage } from "@/lib/errors";
import {
  inviteReply,
  type Friend,
  type FriendProfile,
  type FriendState,
  type InviteResult,
} from "@/lib/friends";
import { done, fail, type Outcome } from "@/lib/server/outcome";
import type { ServerSession } from "@/lib/server/session";

// Wspólne wiersze zmieniają tylko funkcje w bazie: przeglądarka ani ten kod nie mają
// do nich prawa zapisu.

const STALE = "Tego zaproszenia już nie ma. Odśwież stronę.";

export interface FriendsResult {
  error: string | null;
  /** Alfabetycznie, także zaproszenia i dawni znajomi. */
  friends: Friend[];
}

export const loadFriends = cache(async ({ supabase }: ServerSession): Promise<FriendsResult> => {
  const { data, error } = await supabase.rpc("friend_list");
  const rows = (data ?? []) as { friend_id: Id; name: string; state: FriendState }[];
  return {
    error: error ? errorMessage(error) : null,
    friends: rows.map(({ friend_id, name, state }) => ({ id: friend_id, name, state })),
  };
});

/** Mój kod do podania znajomemu. null, gdy się nie wczytał; reszta widoku działa bez niego. */
export async function loadProfile({ supabase }: ServerSession): Promise<FriendProfile | null> {
  const { data, error } = await supabase.rpc("my_profile");
  const [profile] = (error ? [] : (data ?? [])) as { name: string; friend_code: string }[];
  return profile ? { name: profile.name, code: profile.friend_code } : null;
}

/** Każda z funkcji zwraca komunikat po udanej zmianie. */
export async function renewCode({ supabase }: ServerSession): Promise<Outcome<string>> {
  const { data, error } = await supabase.rpc("new_friend_code");
  if (error) return fail(errorMessage(error));
  return data ? done("Masz nowy kod. Stary już nie działa.") : fail("Nie udało się zmienić kodu.");
}

export async function inviteFriend(
  { supabase }: ServerSession,
  code: string
): Promise<Outcome<string>> {
  const { data, error } = await supabase.rpc("invite_friend", { p_code: code });
  if (error) return fail(errorMessage(error));
  const reply = inviteReply(data as InviteResult);
  return reply.error === null ? done(reply.message) : fail(reply.error);
}

export async function answerInvite(
  { supabase }: ServerSession,
  friendId: Id,
  accept: boolean
): Promise<Outcome<string>> {
  const { data, error } = await supabase.rpc("answer_invite", {
    p_friend: friendId,
    p_accept: accept,
  });
  if (error) return fail(errorMessage(error));
  if (!data) return fail(STALE);
  return done(accept ? "Jesteście znajomymi" : "Odrzucono zaproszenie");
}

/** Usuwa znajomego albo cofa moje zaproszenie. */
export async function removeFriend(
  session: ServerSession,
  friendId: Id
): Promise<Outcome<string>> {
  const { friends } = await loadFriends(session);
  const invited = friends.find(({ id }) => id === friendId)?.state === "zaproszony";
  const { data, error } = await session.supabase.rpc("remove_friend", { p_friend: friendId });
  if (error) return fail(errorMessage(error));
  if (!data) return fail(STALE);
  return done(invited ? "Cofnięto zaproszenie" : "Usunięto znajomego");
}
