// Kategorie w Ustawieniach (czysta logika): lista z liczbą wpisów i to, dokąd można przenieść
// wpisy usuwanej. Zapis: lib/server/category-settings.ts.

import {
  plural,
  pluralEntries,
  type Category,
  type CategoryType,
  type Id,
} from "@/lib/budget";
import {
  buildCategoryOptions,
  isSaving,
  sameCategory,
  userValue,
  type CategoryOption,
} from "@/lib/categories";

/** Wiersz z `category_usage()`. */
export interface UsageRow {
  category_id: Id;
  entries: number;
  /** Stałe płatności. */
  rules: number;
}

type Usage = Pick<UsageRow, "entries" | "rules">;

export interface CategoryItem extends CategoryOption, Usage {
  /** Własną można nazwać inaczej i usunąć; w domyślnej zmienia się tylko wygląd. */
  own: boolean;
  /** Limit własnej kategorii, w złotych; znika razem z nią. */
  limit: number | null;
}

/** Kategorie jednego typu: najpierw własne, potem domyślne, jak na listach wyboru. */
export function categoryItems(
  categories: Category[],
  usage: UsageRow[],
  type: CategoryType
): CategoryItem[] {
  const { own, defaults } = buildCategoryOptions(categories, type);
  const count = (rows: Category[]): Usage => {
    const ids = new Set(rows.map(({ id }) => id));
    return usage
      .filter(({ category_id }) => ids.has(category_id))
      .reduce(
        (sum, { entries, rules }) => ({ entries: sum.entries + entries, rules: sum.rules + rules }),
        { entries: 0, rules: 0 }
      );
  };
  return [
    ...own.map((option) => ({
      ...option,
      ...count([option.category]),
      own: true,
      limit: option.category.monthly_limit ?? null,
    })),
    // Domyślna może mieć w bazie kilka starych wierszy; na liście jest jedna.
    ...defaults.map((option) => ({
      ...option,
      ...count(categories.filter((c) => sameCategory(c, option.category))),
      own: false,
      limit: null,
    })),
  ];
}

export const isUsed = ({ entries, rules }: Usage) => entries > 0 || rules > 0;

const pluralRules = (n: number) => plural(n, "stała płatność", "stałe płatności", "stałych płatności");

/** „128 wpisów · 2 stałe płatności”. */
export const usageLabel = ({ entries, rules }: Usage) =>
  [
    entries > 0 && `${entries} ${pluralEntries(entries)}`,
    rules > 0 && `${rules} ${pluralRules(rules)}`,
  ]
    .filter(Boolean)
    .join(" · ") || "bez wpisów";

/** „Dokąd przenieść 12 wpisów i 1 stałą płatność?” */
export function moveQuestion({ entries, rules }: Usage) {
  const parts = [
    entries > 0 && `${entries} ${pluralEntries(entries)}`,
    rules > 0 && (rules === 1 ? "1 stałą płatność" : `${rules} ${pluralRules(rules)}`),
  ].filter(Boolean);
  return `Dokąd przenieść ${parts.join(" i ")}?`;
}

/**
 * Dokąd można przenieść wpisy usuwanej kategorii. Tylko ten sam typ, bo inny zmieniłby salda,
 * i bez skarbonki: przeniesione tam wydatki przestałyby być wydatkami.
 */
export function moveTargets(
  categories: Category[],
  { value, category: { type } }: Pick<CategoryOption, "value" | "category">
): CategoryOption[] {
  const { own, defaults } = buildCategoryOptions(categories, type);
  return [...own, ...defaults].filter(
    (option) => option.value !== value && !isSaving(option.category)
  );
}

/** Własna kategoria z wartości, którą przysyła formularz. */
export const findOwn = (categories: Category[], value: unknown) =>
  (["wydatek", "przychod"] as const)
    .flatMap((type) => buildCategoryOptions(categories, type).own)
    .find(({ category }) => userValue(category) === value)?.category;
