import { describe, expect, it } from "vitest";

import type { CategoryType } from "@/lib/budget";
import { isId, linkedEntryError, newCategoryName, newCategoryValue, parseEntryInput } from "@/lib/entry-input";
import { removalQuestion, savedMessage, type SavedEntry } from "@/lib/entry-message";

const good = { amount: "14,50", type: "wydatek", categoryValue: "default:wydatek:Jedzenie", date: "2026-12-23", description: "  Kawa " };
const error = (patch: Record<string, unknown>) => {
  const result = parseEntryInput({ ...good, ...patch });
  return result.ok ? null : result.error;
};

describe("parseEntryInput", () => {
  it("przyjmuje poprawny wpis i czyści opis", () => {
    expect(parseEntryInput(good)).toEqual({
      ok: true,
      value: { amount: 14.5, type: "wydatek", categoryValue: good.categoryValue, accountId: null, date: "2026-12-23", description: "Kawa" },
    });
    expect(parseEntryInput({ ...good, description: " " })).toMatchObject({ value: { description: null } });
  });

  it("odrzuca błędne i podrobione dane", () => {
    expect(error({ amount: "-5" })).toMatch(/kwotę/);
    expect(error({ amount: 14.5 })).toMatch(/kwotę/);
    expect(error({ date: "2026-02-30" })).toBe("Podaj datę.");
    expect(error({ categoryValue: null })).toBe("Wybierz kategorię.");
    expect(error({ type: "inny" })).toMatch(/wydatek albo przychód/);
    expect(error({ description: "x".repeat(201) })).toMatch(/200/);
    expect([null, "tekst", 5, []].map((raw) => parseEntryInput(raw).ok)).toEqual([false, false, false, false]);
  });

  it("konto jest opcjonalne, ale musi być identyfikatorem", () => {
    const accountId = "11111111-1111-4111-8111-111111111111";
    expect(parseEntryInput({ ...good, accountId })).toMatchObject({ value: { accountId } });
    expect(error({ accountId: null })).toBeNull();
    expect(error({ accountId: "Revolut" })).toBe("Wybierz konto.");
  });

  it("nowa kategoria musi mieć rozsądną nazwę", () => {
    expect(newCategoryName(newCategoryValue(" Ogród "))).toBe("Ogród");
    expect(newCategoryName("user:1")).toBeNull();
    expect(error({ categoryValue: "nowa: " })).toBe("Podaj nazwę kategorii.");
    expect(error({ categoryValue: newCategoryValue("x".repeat(41)) })).toMatch(/40/);
  });

  it("sprawdza identyfikator", () => {
    expect(isId("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect([isId("1"), isId(null), isId("11111111-1111-4111-8111-111111111111 or 1=1")]).toEqual([false, false, false]);
  });
});

describe("savedMessage", () => {
  const entry: SavedEntry = { title: "Kawa", type: "wydatek", date: "2026-12-23", amount: 1450, count: 1, total: 1450 };
  const text = (patch: Partial<SavedEntry>) => savedMessage({ ...entry, ...patch }, "2026-12-23").replace(/\s/g, " ");

  it("mówi, co dodano, a przy powtórce liczy sumę", () => {
    expect(text({})).toBe("Dodano: Kawa, −14,50 zł");
    expect(text({ type: "przychod", title: "Premia", amount: 80000 })).toBe("Dodano: Premia, +800,00 zł");
    expect(text({ count: 4, total: 5950 })).toBe("Kawa: to już 4. raz dziś, razem 59,50 zł");
    expect(text({ count: 2, total: 2900, date: "2026-12-22" })).toBe("Kawa: to już 2. raz wczoraj, razem 29,00 zł");
    expect(text({ count: 2, total: 2900, date: "2026-12-01" })).toBe("Kawa: to już 2. raz tego dnia, razem 29,00 zł");
  });
});

describe("wpis ze zwrotem albo z przelewu ze znajomym", () => {
  const today = "2026-12-23";
  const check = (
    entry: { refunded?: number; friend_transfer_id?: string | null },
    input: { amount?: number; type?: CategoryType; date?: string },
    type: CategoryType = "wydatek"
  ) =>
    linkedEntryError(
      { refunded: 0, friend_transfer_id: null, ...entry },
      type,
      { amount: 100, type: "wydatek", date: today, ...input },
      today
    );

  it("zwykły wpis można zmienić dowolnie", () => {
    expect(check({}, { type: "przychod", amount: 0.01, date: "2027-01-05" })).toBeNull();
  });

  it("wydatek ze zwrotem nie może kosztować mniej, niż wróciło, ani stać się przychodem", () => {
    expect(check({ refunded: 40 }, { amount: 40 })).toBeNull();
    expect(check({ refunded: 40 }, { amount: 39.99 })?.replace(/\s/g, " ")).toMatch(/wróciło już 40,00 zł/);
    expect(check({ refunded: 40 }, { type: "przychod" })).toMatch(/cofnij zwrot/);
  });

  it("przed usunięciem mówi, co stanie się poza samym wpisem", () => {
    const friend = { friend: "kuba", outgoing: true, status: "wyslany" } as const;
    expect(removalQuestion({ refunded: 0 })).toBe("Na pewno usunąć ten wpis?");
    expect(removalQuestion({ refunded: 0, friend })).toBe("Usunąć ten wpis? Przelew zniknie też u drugiej osoby.");
    expect(removalQuestion({ refunded: 5 })).toBe("Usunąć ten wpis? Zwrot znów będzie czekał na Twoją decyzję.");
  });

  it("przelew ze znajomym ma stały rodzaj i nie może być z przyszłości", () => {
    const linked = { friend_transfer_id: "f" };
    expect(check(linked, { amount: 5, date: "2026-12-01" })).toBeNull();
    expect(check(linked, { type: "przychod" })).toMatch(/rodzaju/);
    expect(check(linked, { type: "wydatek" }, "przychod")).toMatch(/rodzaju/);
    expect(check(linked, { date: "2026-12-24" })).toMatch(/przyszłości/);
  });
});
