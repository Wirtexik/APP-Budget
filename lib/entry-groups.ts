// Łączenie takich samych wpisów (czysta logika). Trzy kawy jednego dnia to na
// liście jeden wiersz z sumą; po rozwinięciu widać każdą osobno. Łączy tylko
// widok – w bazie wpisy zostają osobne, więc działa to też dla starych.

import {
  categoryOf,
  toGrosze,
  type Category,
  type CategoryType,
  type Id,
  type Transaction,
} from "@/lib/budget";
import { normalizeText } from "@/lib/filters";

export interface EntryGroup {
  /** Stały klucz wiersza: ten sam po odświeżeniu danych. */
  key: string;
  /** `RRRR-MM-DD`. */
  date: string;
  /** Typ z kategorii; null dla wpisu bez kategorii (nie liczy się do sum). */
  type: CategoryType | null;
  /** Suma wpisów w groszach, zawsze dodatnia. */
  total: number;
  /** Co najmniej jeden, w kolejności z listy. */
  entries: Transaction[];
}

// „Takie same” = ten sam dzień, kategoria i opis, bez wielkości liter i polskich
// znaków. Kategorię porównujemy po typie i nazwie, a nie po id, bo w bazie mogą
// być stare duplikaty. Bez opisu liczy się sama kategoria.
function sameKey(t: Transaction, category: Category | undefined) {
  const kind = category ? `${category.type}:${normalizeText(category.name)}` : "-";
  return `${t.date.slice(0, 10)}|${kind}|${normalizeText(t.description ?? "")}`;
}

// Wiersz stoi tam, gdzie pierwszy z jego wpisów. `merge === false` – każdy
// wpis osobno, w tym samym kształcie danych.
export function groupEntries(
  transactions: Transaction[],
  categoryById: Map<Id, Category>,
  merge: boolean
): EntryGroup[] {
  const groups = new Map<string, EntryGroup>();
  for (const t of transactions) {
    const category = categoryOf(t, categoryById);
    const key = merge ? sameKey(t, category) : t.id;
    const group = groups.get(key);
    if (group) {
      group.entries.push(t);
      group.total += toGrosze(t.amount);
    } else {
      groups.set(key, {
        key,
        date: t.date.slice(0, 10),
        type: category?.type ?? null,
        total: toGrosze(t.amount),
        entries: [t],
      });
    }
  }
  return [...groups.values()];
}

// Opis wiersza. Połączone wpisy mogą różnić się pisownią („Kawa”, „kawa”);
// wygrywa zapis z wielkiej litery, żeby nazwa nie zmieniała się po dodaniu
// kolejnego. Pusty tekst, gdy opisu nie ma.
export function groupDescription(group: EntryGroup) {
  const texts = group.entries.map((t) => t.description?.trim() ?? "");
  return texts.find((text) => /^\p{Lu}/u.test(text)) ?? texts[0];
}

/** Kwota ze znakiem, w groszach: wydatek ujemny, wpis bez kategorii 0. */
export const signedTotal = (group: EntryGroup) =>
  group.type === "przychod" ? group.total : group.type === "wydatek" ? -group.total : 0;

export interface DaySection {
  date: string;
  /** Przychody − wydatki dnia, w groszach. */
  total: number;
  groups: EntryGroup[];
}

/** Wiersze pod nagłówkami dni, w kolejności, w jakiej przyszły. */
export function daySections(groups: EntryGroup[]): DaySection[] {
  const sections: DaySection[] = [];
  for (const group of groups) {
    let section = sections.at(-1);
    if (section?.date !== group.date) {
      section = { date: group.date, total: 0, groups: [] };
      sections.push(section);
    }
    section.groups.push(group);
    section.total += signedTotal(group);
  }
  return sections;
}
