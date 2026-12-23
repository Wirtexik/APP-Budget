import { describe, expect, it } from "vitest";

import type { CategoryRef } from "@/lib/budget";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { OTHER_COLOR, chartColors } from "@/lib/chart-colors";

const expense = (name: string): CategoryRef => ({ name, type: "wydatek" });

describe("chartColors", () => {
  it("domyślna kategoria ma zawsze swój kolor, bez względu na miejsce", () => {
    const [food] = chartColors([expense("Jedzenie")]);
    expect(chartColors([expense("Rachunki"), expense(" jedzenie ")])[1]).toBe(food);
  });

  it("każda domyślna kategoria wydatków ma kolor z zestawu", () => {
    const colors = chartColors(DEFAULT_CATEGORIES.filter((c) => c.type === "wydatek"));
    expect(new Set(colors).size).toBe(6);
    expect(colors).not.toContain(OTHER_COLOR);
  });

  it("kolory na jednym wykresie się nie powtarzają", () => {
    const names = ["Jedzenie", "Rachunki", "Ogród", "Auto", "Dom", "Prezenty", "Zdrowie"];
    expect(new Set(chartColors(names.map(expense))).size).toBe(names.length);
  });

  it("własna kategoria nie zmienia koloru, gdy zmieni się kolejność kwot", () => {
    const [garden, car] = chartColors([expense("Ogród"), expense("Auto")]);
    expect(chartColors([expense("Auto"), expense("Ogród")])).toEqual([car, garden]);
  });

  it("gdy kolorów zabraknie, zostaje szary", () => {
    const many = Array.from({ length: 9 }, (_, i) => expense(`Własna ${i}`));
    expect(chartColors(many).filter((color) => color === OTHER_COLOR)).toHaveLength(1);
  });
});
