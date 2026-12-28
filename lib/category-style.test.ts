import { describe, expect, it } from "vitest";
import { Dumbbell, Tag } from "lucide-react";

import {
  CATEGORY_ICONS,
  CATEGORY_PALETTE,
  categoryIconKey,
  categoryLook,
  categoryStyle,
} from "@/lib/category-style";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { PALETTE } from "@/lib/palette";

describe("categoryStyle", () => {
  it("kategorie domyślne mają własną ikonę i kolor", () => {
    for (const category of DEFAULT_CATEGORIES) {
      const style = categoryStyle(category);
      expect(style.icon).not.toBe(Tag);
      expect(style.color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("rozpoznaje kategorię domyślną bez wielkości liter i spacji", () => {
    expect(categoryStyle({ name: "  jedzenie ", type: "wydatek" })).toEqual(
      categoryStyle({ name: "Jedzenie", type: "wydatek" })
    );
  });

  it("nazwa domyślnej przy innym typie to kategoria własna", () => {
    expect(categoryStyle({ name: "Jedzenie", type: "przychod" }).icon).toBe(Tag);
  });

  it("własne dostają ikonę ogólną i kolor z palety", () => {
    for (const name of ["Kot", "Prezenty", "Wakacje 2026", "Ż", ""]) {
      const style = categoryStyle({ name, type: "wydatek" });
      expect(style.icon).toBe(Tag);
      expect(CATEGORY_PALETTE).toContain(style.color);
    }
  });

  it("ta sama nazwa ma zawsze ten sam kolor, bez względu na wielkość liter i spacje", () => {
    const base = categoryStyle({ name: "Wakacje", type: "wydatek" }).color;
    expect(categoryStyle({ name: "wakacje", type: "wydatek" }).color).toBe(base);
    expect(categoryStyle({ name: "  WAKACJE  ", type: "przychod" }).color).toBe(base);
  });

  it("różne nazwy rozkładają się na więcej niż jeden kolor", () => {
    const colors = new Set(
      ["Kot", "Pies", "Wakacje", "Prezenty", "Książki", "Siłownia"].map(
        (name) => categoryStyle({ name, type: "wydatek" }).color
      )
    );
    expect(colors.size).toBeGreaterThan(1);
  });
});

describe("categoryLook", () => {
  const gym = { name: "Siłownia", type: "wydatek" } as const;

  it("bez wyboru wygląda jak dotąd: ikona domyślna i biały krążek", () => {
    for (const category of DEFAULT_CATEGORIES) {
      const saved = { ...category, icon: null, color: null };
      expect(categoryLook(saved)).toEqual({ icon: categoryStyle(category).icon, color: null });
    }
    expect(categoryLook(gym)).toEqual({ icon: Tag, color: null });
    expect(categoryLook(undefined)).toEqual({ icon: Tag, color: null });
  });

  it("pokazuje ikonę i kolor z Ustawień", () => {
    expect(categoryLook({ ...gym, icon: "sport", color: "violet" })).toEqual({
      icon: Dumbbell,
      color: PALETTE.violet,
    });
    expect(categoryIconKey({ name: "Jedzenie", type: "wydatek", icon: "coffee" })).toBe("coffee");
  });

  it("nieznany klucz z bazy wraca do wyglądu domyślnego", () => {
    const odd = { name: "Jedzenie", type: "wydatek", icon: "rakieta", color: "turkus" } as const;
    expect(categoryLook(odd)).toEqual({ icon: CATEGORY_ICONS.food.icon, color: null });
  });

  it("stara wersja nie zna wyboru, więc się nie zmienia", () => {
    expect(categoryStyle({ ...gym, icon: "sport", color: "violet" } as typeof gym)).toEqual(
      categoryStyle(gym)
    );
  });
});
