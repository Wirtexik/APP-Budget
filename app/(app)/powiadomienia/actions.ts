"use server";

import { markSeen } from "@/lib/server/notices";
import { readSession } from "@/lib/server/session";

const MAX_KEYS = 50;
/** Tyle mieści kolumna `seen_notices.key`. */
const MAX_KEY_LENGTH = 120;

/** Powiadomienia, które użytkownik właśnie zobaczył. */
export async function markSeenAction(keys: unknown): Promise<void> {
  if (!Array.isArray(keys)) return;
  const known = keys.filter(
    (key): key is string => typeof key === "string" && key !== "" && key.length <= MAX_KEY_LENGTH
  );
  if (known.length === 0) return;
  const session = await readSession();
  if (session) await markSeen(session, known.slice(0, MAX_KEYS));
}
