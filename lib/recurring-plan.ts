// Stałe płatności w wersji 2.0 (czysta logika): ile kosztują przez 12 miesięcy, w jakiej
// kolejności stoją i jak je opisać. Same terminy podaje baza (`upcoming_recurring`), więc
// data zakończenia i liczba razy są już w nich uwzględnione. Kwoty w groszach. Formularz:
// lib/recurring-input.ts, pobieranie i zapis: lib/server/recurring.ts.

import {
  DAY_MONTH,
  DAY_MONTH_YEAR,
  categoryOf,
  dateKey,
  formatDate,
  parseDateKey,
  plural,
  shiftDay,
  toGrosze,
  type Category,
  type Id,
} from "@/lib/budget";
import { flowType, isSaving } from "@/lib/categories";
import { daysBetween, type Payment } from "@/lib/dashboard";
import {
  describeFrequency,
  ruleStatus,
  type RecurringRule,
  type RuleStatus,
  type UpcomingOccurrence,
} from "@/lib/recurring";

/** Zlecenie z kontem, z którego płaci. Stara wersja tej kolumny nie czyta. */
export interface Rule extends RecurringRule {
  /** null = konto główne. */
  account_id: Id | null;
}

/** Kolumny `recurring_rules` odpowiadające typowi Rule. */
export const RULE_COLUMNS =
  "id, category_id, account_id, amount, description, frequency, interval_count, start_date, end_date, max_occurrences, is_active, run_index, occurrences_count, next_run_date, created_at";

/** Opis, a bez niego nazwa kategorii. */
export const ruleTitle = (description: string | null, category: Category | undefined) =>
  description?.trim() || category?.name.trim() || "Bez opisu";

/** Ostatni dzień roku, za który liczymy koszt; pierwszym jest jutro. */
export function yearAhead(today: string) {
  const day = parseDateKey(today);
  return dateKey(new Date(day.getFullYear() + 1, day.getMonth(), day.getDate()));
}

/** Zlecenie z nazwą, pod którą je widać. */
export interface NamedRule {
  rule: Rule;
  category: Category | undefined;
  title: string;
}

export interface RuleView extends NamedRule {
  status: RuleStatus;
  /** Suma terminów z najbliższych 12 miesięcy; 0, gdy zlecenie stoi. */
  yearly: number;
}

export interface RuleGroups {
  /** Płatności, od najdroższej w skali roku. */
  payments: RuleView[];
  income: RuleView[];
  /** Odkładanie do skarbonki: ani płatność, ani wpływ. */
  saving: RuleView[];
  /** Wstrzymane, a po nich zakończone. */
  stopped: RuleView[];
}

export function groupRules(
  rules: Rule[],
  occurrences: UpcomingOccurrence[],
  categoryById: Map<Id, Category>,
  today: string
): RuleGroups {
  const until = yearAhead(today);
  const yearly = new Map<Id, number>();
  for (const { rule_id, occurs_on, amount } of occurrences) {
    // Dzisiejszy termin jest już wpisem albo zaraz nim będzie.
    if (occurs_on <= today || occurs_on > until) continue;
    yearly.set(rule_id, (yearly.get(rule_id) ?? 0) + toGrosze(amount));
  }

  const views = rules
    .map((rule): RuleView => {
      const category = categoryOf(rule, categoryById);
      return {
        rule,
        category,
        title: ruleTitle(rule.description, category),
        status: ruleStatus(rule),
        yearly: yearly.get(rule.id) ?? 0,
      };
    })
    .sort((a, b) => b.yearly - a.yearly || a.title.localeCompare(b.title, "pl"));
  const active = views.filter(({ status }) => status === "active");
  return {
    payments: active.filter(({ category }) => flowType(category) !== "przychod" && !isSaving(category)),
    income: active.filter(({ category }) => flowType(category) === "przychod"),
    saving: active.filter(({ category }) => isSaving(category)),
    stopped: [
      ...views.filter(({ status }) => status === "paused"),
      ...views.filter(({ status }) => status === "finished"),
    ],
  };
}

export const yearlyTotal = (views: RuleView[]) =>
  views.reduce((sum, { yearly }) => sum + yearly, 0);

/** Same płatności; odkładanie do skarbonki to dalej moje pieniądze. */
export const spendingOf = (payments: Payment[]) =>
  payments.reduce((sum, { category, amount }) => (flowType(category) === "wydatek" ? sum - amount : sum), 0);

const ON_WEEKDAY = ["w niedzielę", "w poniedziałek", "we wtorek", "w środę", "w czwartek", "w piątek", "w sobotę"];

/** „Co miesiąc, 1. dnia”, „Co 2 tygodnie, w piątek”, „Co rok, 14 marca”. */
export function describeTerm({
  frequency,
  interval_count,
  start_date,
}: Pick<Rule, "frequency" | "interval_count" | "start_date">) {
  const often = describeFrequency(frequency, interval_count);
  const start = parseDateKey(start_date);
  switch (frequency) {
    case "daily":
      return often;
    case "weekly":
      return `${often}, ${ON_WEEKDAY[start.getDay()]}`;
    case "monthly":
      return `${often}, ${start.getDate() === 31 ? "ostatniego dnia" : `${start.getDate()}. dnia`}`;
    case "yearly":
      return `${often}, ${DAY_MONTH.format(start)}`;
  }
}

/** „jeszcze 4 razy”, „do 31.12.2027”; null, gdy zlecenie nie ma końca albo już się skończyło. */
export function describeLeft({
  max_occurrences,
  occurrences_count,
  end_date,
}: Pick<Rule, "max_occurrences" | "occurrences_count" | "end_date">) {
  if (max_occurrences !== null) {
    const left = Math.max(max_occurrences - occurrences_count, 0);
    return left === 0 ? null : `jeszcze ${left} ${plural(left, "raz", "razy", "razy")}`;
  }
  return end_date === null ? null : `do ${formatDate(end_date)}`;
}

/** „dziś”, „jutro”, „27 grudnia”; z rokiem dopiero, gdy to dalej niż za 12 miesięcy. */
export function termLabel(date: string, today: string) {
  if (date <= today) return "dziś";
  if (date === shiftDay(today, 1)) return "jutro";
  return (date > yearAhead(today) ? DAY_MONTH_YEAR : DAY_MONTH).format(parseDateKey(date));
}

/** Kolumna „Następna” na liście. */
export function nextLabel({ rule, status }: Pick<RuleView, "rule" | "status">, today: string) {
  if (status === "paused") return "wstrzymane";
  return rule.next_run_date === null ? "zakończone" : termLabel(rule.next_run_date, today);
}

/**
 * Wpis, o który pewnie chodzi, gdy wybrany dzień jest bliżej niego niż najbliższego terminu.
 * Po terminie wpis już jest, więc „Zapłacone” odhaczyłoby płatność z następnego miesiąca.
 */
export const likelySame = <T extends { date: string }>(
  last: T | undefined,
  term: string,
  date: string
): T | null =>
  last && Math.abs(daysBetween(last.date.slice(0, 10), date)) < daysBetween(date, term) ? last : null;

export const pluralPayments = (n: number) => plural(n, "płatność", "płatności", "płatności");
export const pluralInflows = (n: number) => plural(n, "wpływ", "wpływy", "wpływów");
