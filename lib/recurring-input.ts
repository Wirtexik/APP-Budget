// Dane formularza stałej płatności po stronie serwera (czysta logika).
//
// Człowiek myśli o najbliższej płatności i o tym, ile ich jeszcze będzie, a baza trzyma
// datę startu i liczbę wszystkich wykonań. Formularz pyta o to pierwsze, a tu powstaje
// drugie. Nietknięty termin zostawia dawny start, więc zlecenie nie liczy się od nowa.

import { AMOUNT_ERROR, parseAmount, type CategoryType, type Id } from "@/lib/budget";
import { MAX_DESCRIPTION, categoryValueError, isId } from "@/lib/entry-input";
import { fail, fields, ok, text, type Parsed } from "@/lib/form-input";
import { isDateKey } from "@/lib/history-query";
import {
  toRulePayload,
  validateRuleInput,
  type EndMode,
  type Frequency,
  type RecurringRuleInput,
  type RecurringRulePayload,
} from "@/lib/recurring";
import type { Rule } from "@/lib/recurring-plan";

export interface RuleFormValues {
  amount: string;
  type: CategoryType;
  categoryValue: string | null;
  /** null = konto główne. */
  accountId: Id | null;
  description: string;
  frequency: Frequency;
  intervalCount: number;
  /** Najbliższa płatność. Pusta tylko przy zmianie: zostaje dotychczasowy rytm. */
  nextDate: string;
  endMode: EndMode;
  endDate: string;
  /** Ile razy jeszcze, licząc z najbliższą. */
  times: string;
}

export interface RuleInput {
  type: CategoryType;
  categoryValue: string;
  accountId: Id | null;
  payload: RecurringRulePayload;
}

/** Okno „Zapłacone”: najbliższy termin z prawdziwym dniem. */
export interface PayFormValues {
  amount: string;
  /** null = konto główne. */
  accountId: Id | null;
  date: string;
  /** Termin, który widać w oknie; zapis odhacza tylko ten. */
  term: string;
}

export interface PayInput {
  amount: number;
  accountId: Id | null;
  date: string;
  term: string;
}

export function parsePayInput(raw: unknown): Parsed<PayInput> {
  const data = fields(raw);
  const amount = parseAmount(text(data.amount));
  if (amount === null) return fail(AMOUNT_ERROR);
  const date = text(data.date);
  if (!isDateKey(date)) return fail("Podaj dzień płatności.");
  const accountId = data.accountId ?? null;
  if (accountId !== null && !isId(accountId)) return fail("Wybierz konto.");
  const term = text(data.term);
  return isDateKey(term) ? ok({ amount, accountId, date, term }) : fail("Niepoprawny termin.");
}

const FREQUENCIES: Frequency[] = ["daily", "weekly", "monthly", "yearly"];
const END_MODES: EndMode[] = ["never", "date", "count"];

const NO_DATE = "Podaj datę najbliższej płatności.";

/** Termin, który formularz pokazuje przy zmianie; pusty, gdy zlecenie stoi. */
export const shownDate = ({ is_active, next_run_date }: Pick<Rule, "is_active" | "next_run_date">) =>
  is_active && next_run_date !== null ? next_run_date.slice(0, 10) : "";

// Data startu do zapisania. Zmieniona częstotliwość liczy się od terminu, który widać
// w formularzu: inaczej po zmianie „co miesiąc” na „co rok” baza policzyłaby go po swojemu.
function startOf(nextDate: string, frequency: Frequency, intervalCount: number, rule: Rule | null) {
  if (!rule) return nextDate;
  const sameRhythm = rule.frequency === frequency && rule.interval_count === intervalCount;
  const untouched = nextDate === "" || nextDate === shownDate(rule);
  return untouched && (sameRhythm || nextDate === "") ? rule.start_date.slice(0, 10) : nextDate;
}

/** `rule` – zmieniane zlecenie; null przy nowym. Błędy w kolejności pól formularza. */
export function parseRuleInput(raw: unknown, today: string, rule: Rule | null): Parsed<RuleInput> {
  const data = fields(raw);
  const amount = parseAmount(text(data.amount));
  if (amount === null) return fail(AMOUNT_ERROR);
  const type = data.type === "przychod" || data.type === "wydatek" ? data.type : null;
  if (!type) return fail("Wybierz wydatek albo przychód.");

  const description = text(data.description);
  if (description.length > MAX_DESCRIPTION) {
    return fail(`Opis może mieć najwyżej ${MAX_DESCRIPTION} znaków.`);
  }
  const categoryValue = text(data.categoryValue);
  const wrongCategory = categoryValueError(categoryValue);
  if (wrongCategory) return fail(wrongCategory);
  const accountId = data.accountId ?? null;
  if (accountId !== null && !isId(accountId)) return fail("Wybierz konto.");

  const frequency = FREQUENCIES.find((value) => value === data.frequency);
  if (!frequency) return fail("Wybierz, jak często.");
  const intervalCount = typeof data.intervalCount === "number" ? data.intervalCount : 0;

  const nextDate = text(data.nextDate);
  if (nextDate === "" ? !rule : !isDateKey(nextDate)) return fail(NO_DATE);
  const endMode = END_MODES.find((value) => value === data.endMode) ?? "never";
  const endDate = text(data.endDate);
  if (endMode === "date" && !isDateKey(endDate)) return fail("Podaj datę zakończenia.");
  const times = text(data.times);
  if (endMode === "count" && !/^[1-9]\d{0,4}$/.test(times)) return fail("Podaj, ile razy.");

  const input: RecurringRuleInput = {
    amount,
    description,
    frequency,
    intervalCount,
    startDate: startOf(nextDate, frequency, intervalCount, rule),
    endMode,
    endDate,
    maxOccurrences: endMode === "count" ? Number(times) + (rule?.occurrences_count ?? 0) : null,
  };
  if (input.startDate < today && input.startDate !== rule?.start_date.slice(0, 10)) {
    return fail("Najbliższa płatność nie może być w przeszłości.");
  }
  // Koniec przed najbliższym terminem byłby cichym zakończeniem.
  if (endMode === "date" && nextDate !== "" && endDate < nextDate) {
    return fail("Koniec nie może być przed najbliższą płatnością.");
  }
  const invalid = validateRuleInput(input, today, rule ?? undefined);
  if (invalid) return fail(invalid);
  return ok({ type, categoryValue, accountId, payload: toRulePayload(input) });
}
