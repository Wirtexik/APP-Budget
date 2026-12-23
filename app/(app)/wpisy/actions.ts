"use server";

import { refresh } from "next/cache";

import { isId, parseEntryInput } from "@/lib/entry-input";
import { savedMessage } from "@/lib/entry-message";
import { addEntry, removeEntry, updateEntry } from "@/lib/server/entries";
import { readSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane.
// `refresh()` dokłada do odpowiedzi odświeżony widok, bez osobnego zapytania.

export interface ActionResult {
  /** Komunikat błędu; null po udanym zapisie. */
  error: string | null;
  /** Co powiedzieć po sukcesie. */
  message: string;
}

const failed = (error: string): ActionResult => ({ error, message: "" });
const EXPIRED = "Sesja wygasła – zaloguj się ponownie.";

/** `id === null` – nowy wpis. */
export async function saveEntryAction(id: unknown, values: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(EXPIRED);
  const input = parseEntryInput(values);
  if (!input.ok) return failed(input.error);

  if (id === null) {
    const added = await addEntry(session, input.value);
    if (added.error !== null) return failed(added.error);
    refresh();
    return {
      error: null,
      message: added.value ? savedMessage(added.value, warsawToday()) : "Dodano wpis",
    };
  }

  if (!isId(id)) return failed("Niepoprawny wpis.");
  const updated = await updateEntry(session, id, input.value);
  if (updated.error !== null) return failed(updated.error);
  refresh();
  return { error: null, message: "Zapisano zmiany" };
}

export async function deleteEntryAction(id: unknown): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(EXPIRED);
  if (!isId(id)) return failed("Niepoprawny wpis.");
  const removed = await removeEntry(session, id);
  if (removed.error !== null) return failed(removed.error);
  refresh();
  return { error: null, message: "Usunięto wpis" };
}
