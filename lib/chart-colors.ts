// Kolory kategorii na wykresach wersji 2.0 (czysta logika). Zestaw jest
// z prototypu i ma sprawdzone odróżnianie przy daltonizmie. Kolor należy do
// kategorii, a nie do miejsca na liście. Własne wybory użytkownika: etap 7.

import type { CategoryRef } from "@/lib/budget";
import { DEFAULT_CATEGORIES, sameCategory } from "@/lib/categories";
import { normalizeText } from "@/lib/filters";

const PRESET: Record<string, string> = {
  Jedzenie: "#257de0",
  Rachunki: "#f47230",
  Transport: "#00b894",
  Rozrywka: "#f2a600",
  Zdrowie: "#ee7fac",
  Skarbonka: "#008a17",
};

// Dla własnych kategorii: najpierw fiolet, którego nie ma żadna domyślna, potem
// kolory nieobecnych na wykresie. Czerwony ostatni, bo zlewa się z pomarańczowym.
const SPARE = [
  "#6a4ce2",
  "#257de0",
  "#00b894",
  "#ee7fac",
  "#008a17",
  "#f2a600",
  "#f47230",
  "#ec4647",
];

/** „Pozostałe” i kategorie, dla których zabrakło kolorów. */
export const OTHER_COLOR = "#85868d";

function presetColor(category: CategoryRef) {
  const preset = DEFAULT_CATEGORIES.find((d) => sameCategory(category, d));
  return preset ? PRESET[preset.name] : undefined;
}

// Kolory kategorii widocznych razem na jednym wykresie, w tej samej kolejności;
// żaden się nie powtarza. Własne dostają je według nazwy, więc kolejny wpis,
// który zmienia kolejność kwot, nie przemalowuje wykresu.
export function chartColors(categories: CategoryRef[]): string[] {
  const colors = categories.map(presetColor);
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
