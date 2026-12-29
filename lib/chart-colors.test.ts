import { describe, expect, it } from "vitest";

import type { CategoryRef } from "@/lib/budget";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { OTHER_COLOR, chartColors } from "@/lib/chart-colors";
import { PALETTE } from "@/lib/palette";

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

  it("kolor z Ustawień zostaje, a domyślna kategoria ustępuje i bierze wolny", () => {
    const gym = { ...expense("Siłownia"), color: "blue" };
    const [chosen, food, bills] = chartColors([gym, expense("Jedzenie"), expense("Rachunki")]);
    expect(chosen).toBe(PALETTE.blue.hex);
    expect(food).not.toBe(PALETTE.blue.hex);
    expect(food).not.toBe(OTHER_COLOR);
    expect(bills).toBe(PALETTE.orange.hex);
    // Na wykresie bez Siłowni Jedzenie ma swój zwykły kolor.
    expect(chartColors([expense("Jedzenie")])).toEqual([PALETTE.blue.hex]);
  });

  it("wybrany kolor zmienia też domyślną kategorię, a nieznany klucz nic nie psuje", () => {
    expect(chartColors([{ ...expense("Jedzenie"), color: "red" }])).toEqual([PALETTE.red.hex]);
    expect(chartColors([{ ...expense("Jedzenie"), color: "turkus" }])).toEqual([PALETTE.blue.hex]);
  });

  it("ten sam kolor wybrany dwa razy zostaje w obu", () => {
    const pink = (name: string) => ({ ...expense(name), color: "pink" });
    expect(chartColors([pink("Kino"), pink("Teatr")])).toEqual([PALETTE.pink.hex, PALETTE.pink.hex]);
  });
});
