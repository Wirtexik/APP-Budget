import "server-only";

import { refresh } from "next/cache";

import { failed, type ActionResult, type SaveResult } from "@/lib/action-result";
import type { Outcome } from "@/lib/server/outcome";

/** Udany zapis, który nie rusza sald: do odpowiedzi dokłada odświeżony widok. */
export function saved(message: string): ActionResult {
  refresh();
  return { error: null, message };
}

/** Odpowiedź akcji. Tylko udany zapis dokłada do niej odświeżony widok. */
export function reply({ error, value }: Outcome<SaveResult>): ActionResult {
  if (error !== null) return failed(error);
  if (value.state === "question") return { error: null, message: "", question: value.question };
  if (value.state === "short") return { error: null, message: value.message, confirm: true };
  refresh();
  return { error: null, message: value.message, note: value.note };
}
