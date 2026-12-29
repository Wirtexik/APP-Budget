"use server";

import { SESSION_EXPIRED, failed, type ActionResult } from "@/lib/action-result";
import { DEFAULT_CATEGORIES, defaultValue, isPiggyBreak } from "@/lib/categories";
import { parseCategoryInput, parseCategoryLook } from "@/lib/category-input";
import {
  addCategory,
  removeCategory,
  styleDefault,
  updateCategory,
} from "@/lib/server/category-settings";
import type { Outcome } from "@/lib/server/outcome";
import { saved } from "@/lib/server/reply";
import { readSession, type ServerSession } from "@/lib/server/session";

// Akcje serwera to publiczne punkty wejścia: każda sama sprawdza sesję i dane.

async function run(work: (session: ServerSession) => Promise<Outcome<string>>): Promise<ActionResult> {
  const session = await readSession();
  if (!session) return failed(SESSION_EXPIRED);
  const { error, value } = await work(session);
  return error === null ? saved(value) : failed(error);
}

/** `value` z lib/categories.ts; null = nowa. W domyślnej zmienia się tylko ikona i kolor. */
export async function saveCategoryAction(value: unknown, values: unknown): Promise<ActionResult> {
  const preset = DEFAULT_CATEGORIES.find((c) => defaultValue(c) === value && !isPiggyBreak(c));
  if (preset) return run((session) => styleDefault(session, preset, parseCategoryLook(values)));

  const input = parseCategoryInput(values);
  if (!input.ok) return failed(input.error);
  return run((session) =>
    value === null
      ? addCategory(session, input.value)
      : updateCategory(session, value, input.value)
  );
}

/** `into` – dokąd przenieść wpisy i stałe płatności; null, gdy kategoria jest pusta. */
export async function deleteCategoryAction(value: unknown, into: unknown): Promise<ActionResult> {
  return run((session) => removeCategory(session, value, into));
}
