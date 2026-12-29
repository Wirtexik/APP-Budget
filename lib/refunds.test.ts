import { describe, expect, it } from "vitest";

import type { Category, Entry } from "@/lib/budget";
import { offerExpenses } from "@/lib/refunds";

const byId = new Map<string, Category>([
  ["food", { id: "food", name: "Jedzenie", type: "wydatek" }],
  ["piggy", { id: "piggy", name: "Skarbonka", type: "wydatek" }],
  ["pay", { id: "pay", name: "Premia", type: "przychod" }],
]);
const entry = (id: string, date: string, amount: number, patch: Partial<Entry> = {}): Entry => ({
  id,
  date,
  amount,
  description: id,
  category_id: "food",
  created_at: date,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
  ...patch,
});
const wanted = { amount: 5_000, title: "kolacja", expenseDate: "2026-12-20" };
const offer = (entries: Entry[], query?: string, patch: Partial<typeof wanted> = {}) => {
  const { expenses, matched } = offerExpenses(entries, byId, { ...wanted, ...patch }, query);
  return { ids: expenses.map(({ id }) => id), matched };
};

const entries = [
  entry("Lidl", "2026-12-22", 186),
  entry("nowsza", "2026-12-21", 90, { description: "Kolacja" }),
  entry("ta", "2026-12-20", 100, { description: " KOLACJA " }),
  entry("Taksówka", "2026-12-20", 60),
];

describe("propozycje wydatków do zwrotu", () => {
  it("wydatek z prośby jest pierwszy i wybrany, dalej ten sam tytuł, potem reszta od najnowszych", () => {
    expect(offer(entries)).toEqual({ ids: ["ta", "nowsza", "Lidl", "Taksówka"], matched: "ta" });
  });

  it("nie wybiera sam, gdy nie wie, z którego dnia jest wydatek, albo pasują dwa", () => {
    expect(offer(entries, "", { expenseDate: "2026-12-19" })).toEqual({ ids: ["nowsza", "ta", "Lidl", "Taksówka"], matched: null });
    const twice = [...entries, entry("druga", "2026-12-20", 80, { description: "Kolacja" })];
    expect(offer(twice)).toMatchObject({ ids: ["ta", "druga", "nowsza", "Lidl", "Taksówka"], matched: null });
  });

  it("pomija to, czego zwrot nie może obniżyć", () => {
    const wrong = [
      entry("za mały", "2026-12-20", 49.99),
      entry("już zwrócony", "2026-12-20", 0, { refunded: 100 }),
      entry("przychód", "2026-12-20", 100, { category_id: "pay" }),
      entry("skarbonka", "2026-12-20", 100, { category_id: "piggy" }),
      entry("opłata", "2026-12-20", 100, { transfer_id: "t" }),
      entry("bez kategorii", "2026-12-20", 100, { category_id: null }),
    ];
    expect(offer(wrong).ids).toEqual([]);
    expect(offer([entry("dokładnie tyle", "2026-12-20", 50)]).ids).toEqual(["dokładnie tyle"]);
  });

  it("szuka w opisie i kategorii, bez polskich znaków", () => {
    expect(offer(entries, "taksowka").ids).toEqual(["Taksówka"]);
    expect(offer(entries, "jedz").ids).toHaveLength(4);
    expect(offer(entries, "nie ma").ids).toEqual([]);
  });

  it("wydatek bez opisu ma nazwę kategorii, a lista jest krótka", () => {
    const many = Array.from({ length: 20 }, (_, i) => entry(String(i), "2026-12-01", 70, { description: null }));
    const { expenses } = offerExpenses(many, byId, wanted);
    expect([expenses.length, expenses[0].title]).toEqual([6, "Jedzenie"]);
  });
});
