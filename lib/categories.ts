import type { Category, CategoryRef, CategoryType } from "@/lib/budget";

// Podstawowe kategorie dostępne od razu. W bazie powstają dopiero przy pierwszym
// użyciu (transakcje wymagają `category_id`), potem używany jest ten sam wiersz.
export const DEFAULT_CATEGORIES: CategoryRef[] = [
  { name: "Jedzenie", type: "wydatek" },
  { name: "Transport", type: "wydatek" },
  { name: "Rachunki", type: "wydatek" },
  { name: "Rozrywka", type: "wydatek" },
  { name: "Zdrowie", type: "wydatek" },
  { name: "Skarbonka", type: "wydatek" },
  { name: "Wynagrodzenie", type: "przychod" },
  { name: "Premia", type: "przychod" },
  { name: "Inne przychody", type: "przychod" },
  { name: "Ze skarbonki", type: "przychod" },
];

const normalizeName = (name: string) => name.trim().toLowerCase();

export const sameCategory = (a: CategoryRef, b: CategoryRef) =>
  a.type === b.type && normalizeName(a.name) === normalizeName(b.name);

// Skarbonka (lib/piggy-bank.ts): wrzucenie to zwykły wydatek „Skarbonka”,
// rozbicie – przychód „Ze skarbonki” zapisywany tylko z „Więcej”.
export const PIGGY_DEPOSIT: CategoryRef = { name: "Skarbonka", type: "wydatek" };
export const PIGGY_BREAK: CategoryRef = { name: "Ze skarbonki", type: "przychod" };

/** Wpis rozbicia skarbonki można tylko usunąć (usunięcie cofa rozbicie). */
export const isPiggyBreak = (category: CategoryRef | undefined) =>
  category !== undefined && sameCategory(category, PIGGY_BREAK);

/** Wpis skarbonki: wrzucenie albo rozbicie. */
export const isSaving = (category: CategoryRef | undefined) =>
  category !== undefined && (sameCategory(category, PIGGY_DEPOSIT) || isPiggyBreak(category));

/**
 * Do której sumy należy wpis w wersji 2.0. Odłożone pieniądze to dalej moje pieniądze, więc
 * skarbonka nie jest wydatkiem ani przychodem (null). Na saldo konta działa zwykły typ
 * kategorii, bo pieniądze z niego znikają. Stara wersja liczy skarbonkę po swojemu.
 */
export const flowType = (category: CategoryRef | undefined): CategoryType | null =>
  category === undefined || isSaving(category) ? null : category.type;

export const defaultValue = (c: CategoryRef) => `default:${c.type}:${c.name}`;

export const userValue = (c: Category) => `user:${c.id}`;

// Kategorie dodane przez użytkownika. Wiersze z bazy, które odpowiadają kategorii
// domyślnej (utworzone przy jej pierwszym użyciu), nie są „własne” – nie da się ich usunąć.
export const ownCategories = (categories: Category[]) =>
  categories.filter((c) => !DEFAULT_CATEGORIES.some((d) => sameCategory(c, d)));

export interface CategoryOption<C extends CategoryRef = CategoryRef | Category> {
  value: string;
  label: string;
  /** Wiersz z bazy; domyślna, której nikt jeszcze nie użył, ma tylko nazwę i typ. */
  category: C;
}

export interface CategoryOptions {
  defaults: CategoryOption[];
  own: CategoryOption<Category>[];
}

// Kategorie jednego typu: najpierw domyślne, pod nimi te dodane przez użytkownika.
// Bez „Ze skarbonki” – rozbicie zapisuje tylko skarbonka, żeby nie podbierać ręcznie.
export function buildCategoryOptions(
  categories: Category[],
  type: CategoryType
): CategoryOptions {
  return {
    defaults: DEFAULT_CATEGORIES.filter((c) => c.type === type && !isPiggyBreak(c)).map((c) => ({
      value: defaultValue(c),
      label: c.name,
      category: categories.find((saved) => sameCategory(saved, c)) ?? c,
    })),
    own: ownCategories(categories)
      .filter((c) => c.type === type)
      .map((c) => ({ value: userValue(c), label: c.name, category: c })),
  };
}

/** Nazwa kategorii z wartości selecta; pusty tekst, gdy takiej nie ma. */
export const labelForValue = (value: string, categories: Category[]) =>
  DEFAULT_CATEGORIES.find((c) => defaultValue(c) === value)?.name ??
  categories.find((c) => userValue(c) === value)?.name ??
  "";

// Wartość selecta odpowiadająca kategorii z bazy.
export function valueForCategory(category: Category) {
  const preset = DEFAULT_CATEGORIES.find((d) => sameCategory(category, d));
  return preset ? defaultValue(preset) : userValue(category);
}

// Wartość już istniejącej kategorii o tej nazwie i typie (domyślnej albo
// własnej), bez względu na wielkość liter i spacje; null, gdy takiej nie ma.
// Szybkie dodawanie kategorii zaznacza wtedy istniejącą zamiast tworzyć duplikat.
// „Ze skarbonki” jest pomijana – jej zapis i tak odrzuca `reservedCategoryMessage`.
export function existingCategoryValue(
  categories: Category[],
  target: CategoryRef
): string | null {
  if (isPiggyBreak(target)) return null;
  const preset = DEFAULT_CATEGORIES.find((d) => sameCategory(d, target));
  if (preset) return defaultValue(preset);
  const own = categories.find((c) => sameCategory(c, target));
  return own ? userValue(own) : null;
}

// Komunikat, gdy własna kategoria udawałaby rozbicie skarbonki; null, gdy nazwa jest wolna.
export const reservedCategoryMessage = (target: CategoryRef) =>
  isPiggyBreak(target)
    ? "Przychód „Ze skarbonki” zapisuje tylko rozbicie skarbonki w „Więcej”."
    : null;

// Komunikat, gdy nazwa i typ powieliłyby istniejącą kategorię (domyślną albo
// z bazy), bez względu na wielkość liter i spacje; null, gdy nazwa jest wolna.
// Duplikat kategorii domyślnej byłby niewidoczny jako „własny” (`ownCategories`),
// a zapis wybierałby jeden z dwóch wierszy. `exceptId` – edytowana kategoria.
export function duplicateCategoryMessage(
  categories: Category[],
  target: CategoryRef,
  exceptId?: Category["id"]
): string | null {
  const taken =
    DEFAULT_CATEGORIES.some((d) => sameCategory(d, target)) ||
    categories.some((c) => c.id !== exceptId && sameCategory(c, target));
  return taken ? `Kategoria „${target.name.trim()}” już istnieje.` : null;
}

// Wyjaśnienie, czemu nie można usunąć kategorii; null, gdy nic jej nie używa.
export function categoryUsageMessage(usage: {
  transactions: number;
  rules: number;
}): string | null {
  const { transactions, rules } = usage;
  if (transactions === 0 && rules === 0) return null;

  const usages = [
    transactions > 0 && `transakcje (${transactions})`,
    rules > 0 && `zlecenia stałe (${rules})`,
  ].filter(Boolean);
  const hints = [
    transactions > 0 && "usuń transakcje lub przenieś je do innej kategorii",
    rules > 0 && "usuń zlecenia lub zmień im kategorię w zakładce „Zlecenia”",
  ].filter(Boolean);
  return `Ma przypisane ${usages.join(" i ")}. Najpierw ${hints.join(", a ")}.`;
}
