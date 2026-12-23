import { describe, expect, it } from "vitest";

import {
  parseAcceptInput,
  parsePayInput,
  parseRequestInput,
  parseSendInput,
} from "@/lib/friend-input";

const TODAY = "2026-12-23";
const FRIEND = "11111111-1111-4111-8111-111111111111";
const good = {
  friendId: FRIEND,
  kind: "zwrot",
  amount: "50,00",
  title: "  Kolacja ",
  categoryValue: "default:wydatek:Jedzenie",
  accountId: null,
  date: TODAY,
};
const error = (patch: Record<string, unknown>) => {
  const result = parseSendInput({ ...good, ...patch }, TODAY);
  return result.ok ? null : result.error;
};

describe("nowy przelew", () => {
  it("przyjmuje poprawny i czyści tytuł", () => {
    expect(parseSendInput(good, TODAY)).toEqual({ ok: true, value: { ...good, amount: 50, title: "Kolacja" } });
  });

  it("nie zgaduje osoby, rodzaju ani tytułu", () => {
    expect(error({ friendId: null })).toBe("Wybierz znajomego.");
    expect(error({ friendId: "kuba" })).toBe("Wybierz znajomego.");
    expect(error({ kind: null })).toMatch(/zwrot, czy darowizna/);
    expect(error({ kind: "pożyczka" })).toMatch(/zwrot, czy darowizna/);
    expect(error({ title: "  " })).toMatch(/za co/);
    expect(error({ title: "x".repeat(201) })).toMatch(/200/);
  });

  it("odrzuca złą kwotę, kategorię, konto i datę z przyszłości", () => {
    expect(["0", "-5", "abc", ""].map((amount) => error({ amount }))).toEqual(Array(4).fill(error({ amount: "x" })));
    expect(error({ categoryValue: null })).toBe("Wybierz kategorię.");
    expect(error({ categoryValue: "nowa: " })).toBe("Podaj nazwę kategorii.");
    expect(error({ categoryValue: "default:wydatek:Skarbonka" })).toMatch(/inną kategorię/);
    expect(error({ categoryValue: `nowa:${"x".repeat(41)}` })).toMatch(/40/);
    expect(error({ accountId: "Revolut" })).toBe("Wybierz konto.");
    expect(error({ date: "2026-02-30" })).toBe("Podaj datę.");
    expect(error({ date: "2026-12-24" })).toMatch(/przyszłości/);
    expect([null, "tekst", 5, []].map((raw) => parseSendInput(raw, TODAY).ok)).toEqual(Array(4).fill(false));
  });
});

describe("prośba, odpowiedź na nią i przyjęcie", () => {
  it("prośba nie wymaga dnia wydatku, a błędny pomija", () => {
    const parse = (expenseDate: unknown) => parseRequestInput({ ...good, expenseDate });
    expect(parse("2026-12-20")).toMatchObject({ value: { expenseDate: "2026-12-20", title: "Kolacja" } });
    expect([parse(null), parse("2026-02-30")]).toMatchObject(Array(2).fill({ value: { expenseDate: null } }));
    expect(parseRequestInput({ ...good, amount: "0" }).ok).toBe(false);
  });

  it("„Oddaję” potrzebuje tylko kategorii, konta i dnia", () => {
    const { categoryValue, accountId, date } = good;
    expect(parsePayInput(good, TODAY)).toEqual({ ok: true, value: { categoryValue, accountId, date } });
  });

  it("przyjęcie bez wydatku to przychód, a kwota jest w groszach", () => {
    expect(parseAcceptInput({ amount: 5_000 })).toEqual({ ok: true, value: { amount: 5_000, accountId: null, expenseId: null } });
    expect(parseAcceptInput({ amount: 5_000, expenseId: FRIEND, accountId: FRIEND }).ok).toBe(true);
    expect([{ amount: "50" }, { amount: 0.5 }, { amount: 1, expenseId: "x" }, { amount: 1, accountId: 7 }, null].map((raw) => parseAcceptInput(raw).ok)).toEqual(Array(5).fill(false));
  });
});
