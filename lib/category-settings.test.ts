import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import {
  categoryItems,
  findOwn,
  isUsed,
  moveQuestion,
  moveTargets,
  usageLabel,
  type UsageRow,
} from "@/lib/category-settings";

const row = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  type: "wydatek",
  ...extra,
});
const used = (category_id: string, entries: number, rules = 0): UsageRow => ({
  category_id,
  entries,
  rules,
});

const GYM = row("silownia", "Siłownia", { monthly_limit: 300, icon: "sport", color: "violet" });
const FOOD = row("jedzenie", "Jedzenie");
const SAVED = row("skarbonka", "Skarbonka");
const TAX = row("podatek", "Zwrot podatku", { type: "przychod" });
const ALL = [GYM, FOOD, SAVED, TAX];

describe("categoryItems", () => {
  it("pokazuje najpierw własne, a domyślne także przed pierwszym użyciem", () => {
    const items = categoryItems(ALL, [], "wydatek");
    expect(items.map(({ label }) => label)).toEqual([
      "Siłownia",
      "Jedzenie",
      "Transport",
      "Rachunki",
      "Rozrywka",
      "Zdrowie",
      "Skarbonka",
    ]);
    expect(items.filter(({ own }) => own).map(({ label }) => label)).toEqual(["Siłownia"]);
  });

  it("nie pokazuje „Ze skarbonki”, której nikt nie wybiera", () => {
    const labels = categoryItems(ALL, [], "przychod").map(({ label }) => label);
    expect(labels).toContain("Zwrot podatku");
    expect(labels).not.toContain("Ze skarbonki");
  });

  it("liczy wpisy i stałe płatności, a stare duplikaty domyślnej razem", () => {
    const double = row("jedzenie-2", " jedzenie ");
    const items = categoryItems(
      [...ALL, double],
      [used("silownia", 12, 1), used("jedzenie", 100), used("jedzenie-2", 3, 2), used("obca", 9)],
      "wydatek"
    );
    expect(items.find(({ label }) => label === "Siłownia")).toMatchObject({
      entries: 12,
      rules: 1,
      limit: 300,
    });
    expect(items.filter(({ label }) => label.trim().toLowerCase() === "jedzenie")).toHaveLength(1);
    expect(items.find(({ label }) => label === "Jedzenie")).toMatchObject({ entries: 103, rules: 2 });
  });

  it("wygląd domyślnej bierze z bazy", () => {
    const [food] = categoryItems([row("j", "Jedzenie", { color: "red" })], [], "wydatek");
    expect(food.category).toMatchObject({ color: "red" });
  });
});

describe("moveTargets", () => {
  const gym = categoryItems(ALL, [], "wydatek")[0];

  it("proponuje ten sam typ, bez usuwanej i bez skarbonki", () => {
    const labels = moveTargets(ALL, gym).map(({ label }) => label);
    expect(labels).toEqual(["Jedzenie", "Transport", "Rachunki", "Rozrywka", "Zdrowie"]);
  });

  it("stary duplikat własnej kategorii da się złączyć z drugim", () => {
    const double = row("silownia-2", "siłownia");
    expect(moveTargets([...ALL, double], gym).map(({ value }) => value)).toContain("user:silownia-2");
  });
});

describe("findOwn", () => {
  it("znajduje tylko własne kategorie", () => {
    expect(findOwn(ALL, "user:silownia")).toBe(GYM);
    expect(findOwn(ALL, "user:podatek")).toBe(TAX);
    for (const value of ["user:jedzenie", "default:wydatek:Jedzenie", "user:", null, 3]) {
      expect(findOwn(ALL, value)).toBeUndefined();
    }
  });
});

describe("opisy", () => {
  it("odmienia liczbę wpisów i stałych płatności", () => {
    expect(usageLabel({ entries: 1, rules: 0 })).toBe("1 wpis");
    expect(usageLabel({ entries: 128, rules: 2 })).toBe("128 wpisów · 2 stałe płatności");
    expect(usageLabel({ entries: 0, rules: 5 })).toBe("5 stałych płatności");
    expect(usageLabel({ entries: 0, rules: 0 })).toBe("bez wpisów");
  });

  it("pyta, dokąd przenieść to, co jest w kategorii", () => {
    expect(moveQuestion({ entries: 12, rules: 1 })).toBe(
      "Dokąd przenieść 12 wpisów i 1 stałą płatność?"
    );
    expect(moveQuestion({ entries: 0, rules: 3 })).toBe("Dokąd przenieść 3 stałe płatności?");
    expect(isUsed({ entries: 0, rules: 1 })).toBe(true);
    expect(isUsed({ entries: 0, rules: 0 })).toBe(false);
  });
});
