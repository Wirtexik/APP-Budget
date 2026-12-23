"use client";

import { useState } from "react";

import type { CategoryType } from "@/lib/budget";
import { guessCategory, type EntryDictionary } from "@/lib/entry-memory";

/** Pola, które zależą od siebie w formularzu wpisu i stałej płatności. */
interface Choice {
  type: CategoryType;
  categoryValue: string | null;
  description: string;
}

/**
 * Kategoria podpowiada się z opisu, dopóki użytkownik sam jej nie wybierze. Przy edycji
 * zmiana typu czyści kategorię, a powrót do pierwotnego typu ją przywraca. Każda funkcja
 * zwraca zmianę do wpisania w formularz.
 */
export function useCategoryGuess(
  initial: Choice,
  {
    editing,
    typeChosen,
    dictionary,
  }: {
    editing: boolean;
    /** Typ wybrał użytkownik, więc podpowiedź z opisu go nie zmieni. */
    typeChosen: boolean;
    dictionary: Pick<EntryDictionary, "categories" | "memory">;
  }
) {
  const [picked, setPicked] = useState(editing || initial.categoryValue !== null);
  const [typePicked, setTypePicked] = useState(typeChosen);

  return {
    changeType(values: Choice, type: CategoryType): Partial<Choice> {
      if (type === values.type) return {};
      setTypePicked(true);
      setPicked(false);
      const guess = editing ? null : guessCategory(values.description, dictionary);
      const restored = editing && type === initial.type ? initial.categoryValue : null;
      return { type, categoryValue: guess?.type === type ? guess.value : restored };
    },

    changeDescription(values: Choice, description: string): Partial<Choice> {
      if (picked) return { description };
      const guess = guessCategory(description, dictionary);
      // Wybrany ręcznie typ zostaje; podpowiadamy tylko kategorię tego typu.
      if (!guess || (typePicked && guess.type !== values.type)) {
        return { description, categoryValue: null };
      }
      return { description, type: guess.type, categoryValue: guess.value };
    },

    pickCategory(categoryValue: string | null): Partial<Choice> {
      setPicked(categoryValue !== null);
      return { categoryValue };
    },
  };
}
