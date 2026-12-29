// Limity miesięczne na kategorie (czysta logika). Limit jest kolumną kategorii
// (`monthly_limit`, migracja 20261223230000_limits_goals.sql) i obowiązuje w każdym
// miesiącu, dopóki się go nie zmieni. Limit „Skarbonki” to plan odkładania: dobrze jest go
// wypełnić, więc nie wchodzi do sumy limitów wydatków. Kwoty w groszach. Zapis:
// lib/server/limits.ts.

import { toGrosze, type Category } from "@/lib/budget";
import { DEFAULT_CATEGORIES, PIGGY_DEPOSIT, sameCategory } from "@/lib/categories";
import {
  expensesByCategory,
  paymentsThisMonth,
  type FlowRow,
  type Payment,
} from "@/lib/dashboard";
import { normalizeText } from "@/lib/filters";
import { partOf, shortMoney } from "@/lib/money";

export interface LimitStatus {
  category: Category;
  limit: number;
  /** Wydane (a w skarbonce odłożone) od początku miesiąca do dziś. */
  used: number;
  /** Zaplanowane w tej kategorii do końca miesiąca. */
  planned: number;
  /** To plan odkładania, a nie limit wydatków. */
  saving: boolean;
}

/** Miejsce na liście: domyślne w swojej kolejności, własne, na końcu plan odkładania. */
function place({ category, saving }: LimitStatus) {
  if (saving) return DEFAULT_CATEGORIES.length + 1;
  const preset = DEFAULT_CATEGORIES.findIndex((c) => sameCategory(c, category));
  return preset === -1 ? DEFAULT_CATEGORIES.length : preset;
}

/**
 * Kategorie z limitem i to, ile w nich zostało. Kategorie porównujemy po nazwie, jak na
 * wykresach: stare duplikaty liczą się razem. `paidIn` – wpłaty na wszystkie cele w tym
 * miesiącu, bo to one wypełniają plan odkładania.
 */
export function limitStatuses(
  categories: Category[],
  rows: FlowRow[],
  payments: Payment[],
  paidIn: number,
  today: string
): LimitStatus[] {
  const key = ({ name }: Category) => normalizeText(name);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const used = new Map(
    expensesByCategory(rows, byId, today).map(({ category, total }) => [key(category), total])
  );
  const planned = new Map<string, number>();
  for (const { category, amount } of paymentsThisMonth(payments, today)) {
    planned.set(key(category), (planned.get(key(category)) ?? 0) - amount);
  }

  const statuses = new Map<string, LimitStatus>();
  for (const category of categories) {
    const name = key(category);
    if (category.type !== "wydatek" || !category.monthly_limit || statuses.has(name)) continue;
    const saving = sameCategory(category, PIGGY_DEPOSIT);
    statuses.set(name, {
      category,
      limit: toGrosze(category.monthly_limit),
      used: saving ? paidIn : (used.get(name) ?? 0),
      planned: planned.get(name) ?? 0,
      saving,
    });
  }
  return [...statuses.values()].sort(
    (a, b) => place(a) - place(b) || a.category.name.localeCompare(b.category.name, "pl")
  );
}

/** Odłożenie więcej, niż było w planie, nie jest przekroczeniem. */
export const isOverLimit = ({ limit, used, saving }: LimitStatus) => !saving && used > limit;

/** „368 z 350 zł”. */
export const limitUsage = ({ limit, used }: LimitStatus) => partOf(used, limit);

/** „zostało 314 zł z 1 800 zł”, „18 zł ponad limit”, „wpłacone w całości”. */
export function limitLabel({ limit, used, saving }: LimitStatus) {
  const left = limit - used;
  if (left < 0) return `${shortMoney(-left)} ${saving ? "więcej niż w planie" : "ponad limit"}`;
  if (left === 0) return saving ? "wpłacone w całości" : "limit wykorzystany";
  return `${saving ? "do odłożenia" : "zostało"} ${shortMoney(left)} z ${shortMoney(limit)}`;
}

/** Tyle z limitów wchodzi do obliczeń miesiąca (`monthOutlook` w lib/dashboard.ts). */
export interface LimitPlan {
  /** Limity wydatków razem; null, gdy nie ma żadnego. */
  spending: { limit: number; used: number; planned: number } | null;
  /** Ile jeszcze trzeba odłożyć w tym miesiącu, żeby wypełnić plan. */
  toSave: number;
}

export function limitPlan(statuses: LimitStatus[]): LimitPlan {
  const limited = statuses.filter(({ saving }) => !saving);
  const sum = (field: "limit" | "used" | "planned") =>
    limited.reduce((total, status) => total + status[field], 0);
  const plan = statuses.find(({ saving }) => saving);
  return {
    spending:
      limited.length > 0
        ? { limit: sum("limit"), used: sum("used"), planned: sum("planned") }
        : null,
    toSave: plan ? Math.max(0, plan.limit - plan.used - plan.planned) : 0,
  };
}

/** Wykorzystanie w pełnych procentach. */
export const usedPercent = ({ limit, used }: Pick<LimitStatus, "limit" | "used">) =>
  Math.round((used / limit) * 100);

/** Limity, które mieszczą się wokół pierścienia: najbardziej wykorzystane, w kolejności z listy. */
export function mostUsed(statuses: LimitStatus[], count: number): LimitStatus[] {
  const chosen = new Set(
    [...statuses].sort((a, b) => b.used / b.limit - a.used / a.limit).slice(0, count)
  );
  return statuses.filter((status) => chosen.has(status));
}
