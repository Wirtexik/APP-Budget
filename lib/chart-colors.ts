// Kolory kategorii na wykresach wersji 2.0 (czysta logika). Zestaw jest
// z prototypu i ma sprawdzone odróżnianie przy daltonizmie. Kolor należy do
// kategorii, a nie do miejsca na liście. Najpierw liczy się ten z Ustawień.

import type { CategoryRef } from "@/lib/budget";
import { DEFAULT_CATEGORIES, sameCategory } from "@/lib/categories";
import type { StyledCategory } from "@/lib/category-style";
import { normalizeText } from "@/lib/filters";
import { PALETTE, paletteColor } from "@/lib/palette";

const PRESET: Record<string, string> = {
  Jedzenie: PALETTE.blue.hex,
  Rachunki: PALETTE.orange.hex,
  Transport: PALETTE.mint.hex,
  Rozrywka: PALETTE.yellow.hex,
  Zdrowie: PALETTE.pink.hex,
  Skarbonka: PALETTE.green.hex,
};

// Dla własnych kategorii: najpierw fiolet, którego nie ma żadna domyślna, potem
// kolory nieobecnych na wykresie. Czerwony ostatni, bo zlewa się z pomarańczowym.
const SPARE = [
  PALETTE.violet.hex,
  PALETTE.blue.hex,
  PALETTE.mint.hex,
  PALETTE.pink.hex,
  PALETTE.green.hex,
  PALETTE.yellow.hex,
  PALETTE.orange.hex,
  PALETTE.red.hex,
];

/** „Pozostałe” i kategorie, dla których zabrakło kolorów. */
export const OTHER_COLOR = "#85868d";

function presetColor(category: CategoryRef) {
  const preset = DEFAULT_CATEGORIES.find((d) => sameCategory(category, d));
  return preset ? PRESET[preset.name] : undefined;
}

// Kolory kategorii widocznych razem na jednym wykresie, w tej samej kolejności.
// Wybrany w Ustawieniach zostaje zawsze, a domyślna kategoria, której kolor ktoś wybrał
// dla innej, dostaje wolny, więc powtórzyć się mogą tylko dwa wybrane. Własne bez wyboru
// dostają kolory według nazwy: kolejny wpis, który zmienia kolejność kwot, nie
// przemalowuje wykresu.
export function chartColors(categories: StyledCategory[]): string[] {
  const chosen = categories.map(({ color }) => paletteColor(color)?.hex);
  const colors = categories.map((category, i) => {
    const preset = presetColor(category);
    return chosen[i] ?? (preset && chosen.includes(preset) ? undefined : preset);
  });
  const free = SPARE.filter((color) => !colors.includes(color));
  const own = categories
    .map(({ name }, index) => ({ name: normalizeText(name), index }))
    .filter(({ index }) => colors[index] === undefined)
    .sort((a, b) => a.name.localeCompare(b.name, "pl"));
  own.forEach(({ index }, n) => {
    colors[index] = free[n];
  });
  return colors.map((color) => color ?? OTHER_COLOR);
}
