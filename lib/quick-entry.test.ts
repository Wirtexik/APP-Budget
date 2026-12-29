import { describe, expect, it } from "vitest";

import type { Account } from "@/lib/accounts";
import type { Category } from "@/lib/budget";
import { buildMemory, guessCategory, recallEntry, type EntryDictionary } from "@/lib/entry-memory";
import { parseQuickEntry } from "@/lib/quick-entry";

const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "garden", name: "Ogród", type: "wydatek" },
  { id: "pay", name: "Wynagrodzenie", type: "przychod" },
  { id: "broke", name: "Ze skarbonki", type: "przychod" },
];
const byId = new Map(categories.map((c) => [c.id, c]));
const row = (description: string | null, category_id: string | null) => ({ description, category_id });
const memory = buildMemory(
  [
    row("Kawa", "food"),
    row("kawa", "garden"),
    row("Zakupy w Lidlu", "food"),
    row("Kawa sadzonka", "garden"),
    row(null, "food"),
    row("Bez kategorii", null),
    row("Rozbicie", "broke"),
  ],
  byId
);
const account = (id: string, name: string, is_hidden = false): Account => ({
  id,
  name,
  kind: "bank",
  icon: null,
  color: null,
  is_main: id === "main",
  is_hidden,
  opening_date: "2026-12-01",
  opening_at: null,
  opening_complete: false,
});
const accounts = [
  account("main", "Konto główne"),
  account("cash", "Gotówka"),
  account("revolut", "Revolut"),
  account("card", "Karta"),
  account("ing", "ING"),
  account("old", "Stare konto", true),
];
const dictionary: EntryDictionary = {
  goals: [], categories, memory, accounts };
// Środa.
const TODAY = "2026-12-23";
const parse = (text: string) => parseQuickEntry(text, TODAY, dictionary);

describe("pamięć opisów", () => {
  it("pamięta ostatnią kategorię, bez powtórzeń, pustych i rozbić skarbonki", () => {
    expect(memory).toEqual([
      { text: "Kawa", categoryId: "food" },
      { text: "Zakupy w Lidlu", categoryId: "food" },
      { text: "Kawa sadzonka", categoryId: "garden" },
    ]);
  });

  it("dopasowuje opis dokładny, zawarty i po początku wyrazu", () => {
    expect(recallEntry("KAWA", memory)?.categoryId).toBe("food");
    expect(recallEntry("kawa sadzonka z targu", memory)?.categoryId).toBe("garden");
    expect(recallEntry("lidl", memory)?.text).toBe("Zakupy w Lidlu");
    expect(recallEntry("w", memory)).toBeNull();
    expect(recallEntry("paliwo", memory)).toBeNull();
  });

  it("bez historii zgaduje po nazwie kategorii i typowych słowach", () => {
    const empty = { categories, memory: [] };
    expect(guessCategory("ogrod ziemia", empty)).toEqual({ value: "user:garden", type: "wydatek" });
    expect(guessCategory("tankowanie", empty)).toEqual({ value: "default:wydatek:Transport", type: "wydatek" });
    expect(guessCategory("wypłata", empty)).toEqual({ value: "default:przychod:Wynagrodzenie", type: "przychod" });
    expect(guessCategory("coś dziwnego", empty)).toBeNull();
  });
});

describe("parseQuickEntry", () => {
  it("rozkłada tekst na opis, kwotę, datę i kategorię", () => {
    expect(parse("kawa 14,50 wczoraj")).toEqual({
      amount: 1450,
      date: "2026-12-22",
      description: "Kawa",
      type: "wydatek",
      categoryValue: "default:wydatek:Jedzenie",
      accountId: null,
    });
  });

  it.each([
    ["kawa 14,50 revolut", "revolut"],
    ["kawa z Revoluta 14,50 wczoraj", "revolut"],
    ["revolut kawa 14,50", "revolut"],
    ["kawa 14,50 gotówką", "cash"],
    ["kawa 14,50 w gotówce", "cash"],
    ["kawa 14,50 z konta głównego", "main"],
    ["kawa 14,50 kartą", "card"],
    ["kawa 14,50 z ING", "ing"],
  ])("konto: %s", (text, id) => {
    expect(parse(text)).toMatchObject({
      accountId: id,
      description: "Kawa",
      amount: 1450,
      categoryValue: "default:wydatek:Jedzenie",
    });
  });

  it("nie bierze za konto podobnych słów, kont schowanych ani znanych opisów", () => {
    expect(parse("kartka 5")).toMatchObject({ accountId: null, description: "Kartka" });
    expect(parse("danie gotowe 15")).toMatchObject({ accountId: null, description: "Danie gotowe" });
    expect(parse("buty stare konto 5")).toMatchObject({ accountId: null });
    const known = { ...dictionary, memory: [{ text: "Doładowanie Revolut", categoryId: "food" }] };
    expect(parseQuickEntry("doładowanie revolut 50", TODAY, known)).toMatchObject({
      accountId: null,
      description: "Doładowanie revolut",
    });
  });

  it.each([
    ["obiad 38", 3800],
    ["38 zł obiad", 3800],
    ["obiad 38zł", 3800],
    ["obiad 38.5", 3850],
    ["czynsz 1 450", 145000],
    ["czynsz 1 450,99 zł", 145099],
    ["bilet 20 minut 4,40", 440],
    ["bilet 4,40 na 20 minut", 440],
    ["prezent 50 zł dla 2 osób", 5000],
  ])("kwota: %s", (text, amount) => {
    expect(parse(text)?.amount).toBe(amount);
  });

  it.each([
    ["kawa 5", "2026-12-23"],
    ["kawa 5 przedwczoraj", "2026-12-21"],
    ["kawa 5 w poniedziałek", "2026-12-21"],
    ["we wtorek kawa 5", "2026-12-22"],
    ["kawa 5 środa", "2026-12-16"],
    ["kawa 5 20.12", "2026-12-20"],
    ["kawa 5 3.01", "2027-01-03"],
    ["kawa 5 20.12.2025", "2025-12-20"],
    ["kawa 5 6 grudnia", "2026-12-06"],
  ])("data: %s", (text, date) => {
    const entry = parse(text);
    expect(entry?.date).toBe(date);
    expect([entry?.amount, entry?.description]).toEqual([500, "Kawa"]);
  });

  it("„12.10” bez innej liczby to kwota, a w styczniu „30.12” to poprzedni rok", () => {
    expect(parse("kawa 12.10")).toMatchObject({ amount: 1210, date: TODAY });
    expect(parseQuickEntry("kawa 5 30.12", "2027-01-02", dictionary)?.date).toBe("2026-12-30");
  });

  it("rozpoznaje przychód po kategorii albo po plusie", () => {
    expect(parse("wypłata 7400")).toMatchObject({ type: "przychod", categoryValue: "default:przychod:Wynagrodzenie" });
    expect(parse("+50 od babci")).toMatchObject({ type: "przychod", categoryValue: null, description: "Od babci" });
    expect(parse("kawa +5")).toMatchObject({ type: "przychod", categoryValue: null });
  });

  it("bez kwoty albo z kwotą poza zakresem nie ma wpisu", () => {
    expect([parse("kawa"), parse(""), parse("kawa 0"), parse("kawa 999999999")]).toEqual([null, null, null, null]);
  });

  it("sama kwota też wystarczy, tylko bez opisu i kategorii", () => {
    expect(parse("20")).toEqual({ amount: 2000, date: TODAY, description: "", type: "wydatek", categoryValue: null, accountId: null });
  });
});
