import { describe, expect, it } from "vitest";

import { parseCategoryInput, parseCategoryLook } from "@/lib/category-input";

const VALID = { name: " Siłownia ", type: "wydatek", icon: "sport", color: "violet" };

describe("parseCategoryInput", () => {
  it("przyjmuje poprawną kategorię i obcina spacje na brzegach nazwy", () => {
    expect(parseCategoryInput(VALID)).toEqual({
      ok: true,
      value: { name: "Siłownia", type: "wydatek", icon: "sport", color: "violet" },
    });
  });

  it("wymaga nazwy i typu", () => {
    expect(parseCategoryInput({ ...VALID, name: "   " })).toEqual({
      ok: false,
      error: "Podaj nazwę kategorii.",
    });
    expect(parseCategoryInput({ ...VALID, name: "a".repeat(41) }).ok).toBe(false);
    expect(parseCategoryInput({ ...VALID, type: "transfer" }).ok).toBe(false);
  });

  it("nie zakłada niczego o kształcie danych", () => {
    for (const raw of [null, undefined, 5, "x", [], { name: 7 }, { name: { trim: 1 } }]) {
      expect(parseCategoryInput(raw).ok).toBe(false);
    }
  });
});

describe("parseCategoryLook", () => {
  it("nieznany wygląd zamienia na domyślny", () => {
    expect(parseCategoryLook({ icon: "rakieta", color: "#ff0000" })).toEqual({ icon: null, color: null });
    expect(parseCategoryLook({ icon: "constructor", color: 3 })).toEqual({ icon: null, color: null });
    expect(parseCategoryLook(null)).toEqual({ icon: null, color: null });
  });
});
