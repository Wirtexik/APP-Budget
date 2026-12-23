// Łączenie takich samych wpisów (czysta logika). Trzy kawy jednego dnia to na
// liście jeden wiersz z sumą; po rozwinięciu widać każdą osobno. Łączy tylko
// widok – w bazie wpisy zostają osobne, więc działa to też dla starych. Konto nie
// ma znaczenia: kawa z karty i kawa z gotówki to jeden wiersz, a konta widać w nim.
// Sumy są po zwrotach, bo tyle wydatek kosztował.

import {
  categoryOf,
  toGrosze,
  type Category,
  type CategoryType,
  type Entry,
  type Id,
} from "@/lib/budget";
import { flowType } from "@/lib/categories";
import { normalizeText } from "@/lib/filters";

export interface EntryGroup {
  /** Stały klucz wiersza: ten sam po odświeżeniu danych. */
  key: string;
  /** `RRRR-MM-DD`. */
  date: string;
  /** null dla wpisu skarbonki i wpisu bez kategorii: nie liczą się do sum. */
  type: CategoryType | null;
  /** Suma wpisów w groszach, zawsze dodatnia. */
  total: number;
  /** Co najmniej jeden, w kolejności z listy. */
  entries: Entry[];
}

// „Takie same” = ten sam dzień, kategoria i opis, bez wielkości liter i polskich
// znaków. Kategorię porównujemy po typie i nazwie, a nie po id, bo w bazie mogą
// być stare duplikaty. Bez opisu liczy się sama kategoria.
function sameKey(t: Entry, category: Category | undefined) {
  const kind = category ? `${category.type}:${normalizeText(category.name)}` : "-";
  return `${t.date.slice(0, 10)}|${kind}|${normalizeText(t.description ?? "")}`;
}

// Wpis z własną historią: część wróciła albo to przelew ze znajomym. Stoi osobno, bo
// w połączonym wierszu nie byłoby widać, którego wpisu to dotyczy.
const hasStory = (t: Entry) => t.friend_transfer_id !== null || toGrosze(t.refunded) > 0;

// Wiersz stoi tam, gdzie pierwszy z jego wpisów. `merge === false` – każdy
// wpis osobno, w tym samym kształcie danych.
export function groupEntries(
  entries: Entry[],
  categoryById: Map<Id, Category>,
  merge: boolean
): EntryGroup[] {
  const groups = new Map<string, EntryGroup>();
  for (const t of entries) {
    const category = categoryOf(t, categoryById);
    const key = merge && !hasStory(t) ? sameKey(t, category) : t.id;
    const group = groups.get(key);
    if (group) {
      group.entries.push(t);
      group.total += toGrosze(t.amount);
    } else {
      groups.set(key, {
        key,
        date: t.date.slice(0, 10),
        type: flowType(category),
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

/** Nazwa wiersza: opis, a bez niego kategoria. */
export const groupTitle = (group: EntryGroup, category: Category | undefined) =>
  groupDescription(group) || category?.name.trim() || "Bez opisu";

/** Kwota ze znakiem, w groszach: wydatek ujemny; wpis skarbonki i bez kategorii 0. */
export const signedTotal = (group: EntryGroup) =>
  group.type === "przychod" ? group.total : group.type === "wydatek" ? -group.total : 0;
