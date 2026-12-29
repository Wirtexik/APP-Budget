import { describe, expect, it } from "vitest";

import { shiftDay, type Category, type Entry } from "@/lib/budget";
import { unusualExpenses } from "@/lib/unusual";

const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "bills", name: "Rachunki", type: "wydatek" },
  { id: "fun", name: "Rozrywka", type: "wydatek" },
];
const byId = new Map(categories.map((c) => [c.id, c]));
const DECEMBER = { from: "2026-12-01", until: "2026-12-23" };

let counter = 0;
const entry = (
  date: string,
  amount: number,
  description: string | null,
  category_id = "food",
  patch: Partial<Entry> = {}
): Entry => ({
  id: `wpis-${++counter}`,
  amount,
  date,
  description,
  category_id,
  created_at: `${date}T12:00:00Z`,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
  ...patch,
});
/** Co kilka dni wstecz od końca listopada. */
const past = (amounts: number[], description: string | null, category = "food", step = 5) =>
  amounts.map((amount, i) => entry(shiftDay("2026-11-28", -i * step), amount, description, category));

const find = (rows: Entry[]) =>
  unusualExpenses(rows, byId, DECEMBER, 4).map(({ entry: e, basis, typical }) => [
    e.description,
    e.amount,
    basis,
    typical,
  ]);

describe("unusualExpenses", () => {
  it("rachunek porównuje z poprzednim", () => {
    const rows = [entry("2026-11-15", 168, "Prąd", "bills"), entry("2026-12-15", 232, "prąd ", "bills")];
    expect(find(rows)).toEqual([["prąd ", 232, "last", 168_00]]);
    expect(find([rows[0], entry("2026-12-15", 200, "Prąd", "bills")])).toEqual([]);
  });

  it("dwie wizyty w sklepie w odstępie kilku dni to za mało, żeby coś wskazać", () => {
    expect(find([entry("2026-12-03", 60, "Lidl"), entry("2026-12-08", 190, "Lidl")])).toEqual([]);
  });

  it("częsty zakup porównuje ze zwykłą kwotą i jej wahaniami", () => {
    const usual = past([150, 90, 170, 130, 110, 160], "Lidl");
    expect(find([...usual, entry("2026-12-05", 230, "Lidl")])).toEqual([]);
    expect(find([...usual, entry("2026-12-05", 420, "Lidl")])).toEqual([["Lidl", 420, "same", 140_00]]);
  });

  it("kawa dwa razy droższa niż zwykle nikogo nie obchodzi", () => {
    expect(find([...past([14, 14, 14, 14], "Kawa"), entry("2026-12-05", 28, "Kawa")])).toEqual([]);
  });

  it("nowy zakup porównuje z kategorią, gdy jest w niej dość wpisów", () => {
    const evenings = past([40, 45, 50, 42, 48, 55, 38, 45, 60, 44], "Kino", "fun", 9);
    const concert = entry("2026-12-12", 189, "Koncert", "fun");
    expect(find([...evenings, concert])).toEqual([["Koncert", 189, "category", 45_00]]);
    expect(find([...evenings.slice(0, 5), concert])).toEqual([]);
  });

  it("pierwszy zakup w nowej kategorii porównuje ze zwykłym zakupem", () => {
    const fridge = entry("2026-12-05", 3250, "Lodówka", "fun");
    const coffees = past([14, 15, 14, 16, 14, 14, 15, 14, 14, 15], "Kawa");
    expect(find([...coffees, fridge])).toEqual([["Lodówka", 3250, "any", 14_00]]);
    expect(find([...coffees, entry("2026-12-05", 120, "Książki", "fun")])).toEqual([]);
  });

  it("w pierwszym miesiącu duży rachunek nie jest nietypowy", () => {
    const coffees = Array.from({ length: 12 }, (_, i) => entry(shiftDay("2026-12-01", i), 14, "Kawa"));
    expect(find([...coffees, entry("2026-12-15", 1800, "Czynsz", "bills")])).toEqual([]);
  });

  it("w kategorii, w której bywa drogo, drogi zakup nie jest nietypowy", () => {
    const food = [...past([14, 14, 14, 14, 14, 14, 14], "Kawa"), ...past([190, 210, 180, 200], "Lidl", "food", 7)];
    expect(find([...food, entry("2026-12-05", 160, "Auchan")])).toEqual([]);
  });

  it("wpis bez opisu porównuje od razu z kategorią", () => {
    const rows = [...past([20, 22, 25, 18, 30, 24, 21, 19, 26, 23], null), entry("2026-12-09", 300, null)];
    expect(find(rows)).toEqual([[null, 300, "category", 22_50]]);
  });

  it("pomija stałe płatności, inne miesiące i to, co było później", () => {
    const rows = [
      entry("2026-11-01", 100, "Czynsz", "bills", { recurring_rule_id: "czynsz" }),
      entry("2026-12-01", 1200, "Czynsz", "bills", { recurring_rule_id: "czynsz" }),
      entry("2026-10-10", 100, "Gaz", "bills"),
      entry("2026-11-10", 300, "Gaz", "bills"),
      entry("2026-12-10", 160, "Woda", "bills"),
      entry("2027-01-10", 80, "Woda", "bills"),
    ];
    expect(find(rows)).toEqual([]);
  });

  it("zaczyna od tego, który najbardziej odstaje, i pokazuje najwyżej tyle, ile się mieści", () => {
    const rows = ["Prąd", "Gaz", "Woda", "Ciepło", "Ścieki"].flatMap((name, i) => [
      entry("2026-11-10", 100, name, "bills"),
      entry("2026-12-10", 200 + i * 10, name, "bills"),
    ]);
    expect(find(rows).map(([name]) => name)).toEqual(["Ścieki", "Ciepło", "Woda", "Gaz"]);
  });
});
