// Pamięć opisów: „kawa” była ostatnio w Jedzeniu, więc następna też tam trafi
// (czysta logika). Dane: ostatnie wpisy użytkownika, app/(app)/wpisy/slownik.

import type { Account } from "@/lib/accounts";
import type { Category, CategoryType, Id, Transaction } from "@/lib/budget";
import type { SavedGoal } from "@/lib/goals";
import {
  DEFAULT_CATEGORIES,
  buildCategoryOptions,
  defaultValue,
  isPiggyBreak,
  sameCategory,
  valueForCategory,
} from "@/lib/categories";
import { normalizeText } from "@/lib/filters";

export interface RememberedEntry {
  /** Opis tak, jak go wpisano ostatnim razem. */
  text: string;
  categoryId: Id;
}

export interface EntryDictionary {
  categories: Category[];
  memory: RememberedEntry[];
  /** Pusta lista, gdy kont nie udało się wczytać; wpis trafia wtedy na główne. */
  accounts: Account[];
  /** Trwające cele; pusta lista także wtedy, gdy nie udało się ich wczytać. */
  goals: SavedGoal[];
}

const words = (text: string) =>
  normalizeText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

// Niepowtarzalne opisy od ostatnio użytych. `rows` przychodzą od najnowszych,
// więc przy zmianie zdania wygrywa ostatnia kategoria.
export function buildMemory(
  rows: Pick<Transaction, "description" | "category_id">[],
  categoryById: Map<Id, Category>,
  limit = 300
): RememberedEntry[] {
  const seen = new Set<string>();
  const memory: RememberedEntry[] = [];
  for (const { description, category_id } of rows) {
    const text = description?.trim();
    const category = category_id ? categoryById.get(category_id) : undefined;
    if (!text || !category || isPiggyBreak(category)) continue;
    const key = normalizeText(text);
    if (seen.has(key)) continue;
    seen.add(key);
    memory.push({ text, categoryId: category.id });
    if (memory.length === limit) break;
  }
  return memory;
}

// Najpierw ten sam opis, potem znany opis zawarty w tekście („kawa” w „kawa na
// stacji”, najdłuższy wygrywa), na końcu odwrotnie („lidl” w „Zakupy w Lidlu”).
export function recallEntry(text: string, memory: RememberedEntry[]): RememberedEntry | null {
  const wanted = words(text);
  if (wanted.length === 0) return null;
  const key = wanted.join(" ");

  let inside: { entry: RememberedEntry; size: number } | null = null;
  let around: RememberedEntry | null = null;
  for (const entry of memory) {
    const known = words(entry.text);
    if (known.length === 0) continue;
    if (known.join(" ") === key) return entry;
    if (known.length > (inside?.size ?? 0) && known.every((w) => wanted.includes(w))) {
      inside = { entry, size: known.length };
    }
    if (!around && wanted.every((w) => w.length > 2 && known.some((k) => k.startsWith(w)))) {
      around = entry;
    }
  }
  return inside?.entry ?? around;
}

// Podpowiedzi na start, zanim użytkownik ma własną historię. Początki wyrazów,
// bez polskich znaków.
const STARTERS: Record<string, string[]> = {
  Jedzenie: ["kaw", "obiad", "sniadan", "kolacj", "lunch", "pizz", "zakup", "lidl", "biedronk", "zabk", "restaurac", "chleb"],
  Transport: ["paliw", "benzyn", "tankow", "bilet", "autobus", "tramwaj", "pociag", "pkp", "uber", "bolt", "taksow", "parking"],
  Rachunki: ["prad", "gaz", "wod", "czynsz", "internet", "telefon", "ogrzewan", "rachun"],
  Rozrywka: ["kin", "netflix", "spotify", "hbo", "koncert", "gra", "gry", "teatr"],
  Zdrowie: ["aptek", "lek", "dentyst", "wizyt", "badan"],
  Wynagrodzenie: ["wyplat", "pensj", "wynagrodz"],
  Premia: ["premi", "bonus"],
};

export interface CategoryGuess {
  /** Wartość wyboru kategorii, patrz lib/categories.ts. */
  value: string;
  type: CategoryType;
}

export function guessCategory(
  text: string,
  { categories, memory }: Pick<EntryDictionary, "categories" | "memory">
): CategoryGuess | null {
  const remembered = recallEntry(text, memory);
  const known = remembered && categories.find((c) => c.id === remembered.categoryId);
  if (known) return { value: valueForCategory(known), type: known.type };

  const typed = words(text);
  if (typed.length === 0) return null;

  // Sama nazwa kategorii, np. „transport 20”.
  for (const type of ["wydatek", "przychod"] as const) {
    const { defaults, own } = buildCategoryOptions(categories, type);
    const named = [...own, ...defaults].find((option) => {
      const name = words(option.label);
      return name.length > 0 && name.every((w) => typed.includes(w));
    });
    if (named) return { value: named.value, type };
  }

  for (const [name, starts] of Object.entries(STARTERS)) {
    if (!typed.some((w) => starts.some((s) => w.startsWith(s)))) continue;
    const category = DEFAULT_CATEGORIES.find((c) => c.name === name);
    if (!category) continue;
    const saved = categories.find((c) => sameCategory(c, category));
    return { value: saved ? valueForCategory(saved) : defaultValue(category), type: category.type };
  }
  return null;
}
