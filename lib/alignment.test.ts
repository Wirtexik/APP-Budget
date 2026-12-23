import { describe, expect, it } from "vitest";

import type { Account } from "@/lib/accounts";
import { pendingTotal, settlingItems } from "@/lib/alignment";
import type { Category, Entry } from "@/lib/budget";
import type { RefundDetails } from "@/lib/refunds";
import type { Transfer } from "@/lib/transfers";

const TODAY = "2026-12-21";
const byId = new Map<string, Category>([
  ["food", { id: "food", name: "Jedzenie", type: "wydatek" }],
  ["pay", { id: "pay", name: "Wynagrodzenie", type: "przychod" }],
]);
const account = (id: string, name: string): Account => ({
  id,
  name,
  kind: "bank",
  icon: null,
  color: null,
  is_main: id === "main",
  is_hidden: false,
  opening_date: "2026-12-01",
  opening_at: null,
  opening_complete: false,
});
const accounts = [account("main", "Konto główne"), account("card", "Revolut")];
const entry = (id: string, date: string, patch: Partial<Entry> = {}): Entry => ({
  id,
  date,
  amount: 79,
  description: id,
  category_id: "food",
  created_at: `${date}T08:00:00Z`,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
  ...patch,
});
const transfer = (id: string, date: string): Transfer => ({
  id,
  date,
  from_account_id: "main",
  to_account_id: "card",
  amount: 300,
  description: null,
  created_at: date,
  fee: 5,
  from_moment: null,
  to_moment: null,
  goal: null,
  goal_out: false,
});

const refund = (id: string, date: string, account_id: string): RefundDetails => ({
  id,
  date,
  account_id,
  expense_id: "x",
  amount: 40,
  friend_transfer_id: "f",
  moment: null,
  created_at: date,
  expense: "Kolacja",
  friend: "kuba",
});

const details = {
  accounts,
  categoryById: byId,
  today: TODAY,
  entries: [
    entry("kawa", TODAY),
    entry("jutro", "2026-12-22"),
    entry("wczorajsze zakupy", "2026-12-20"),
    entry("Internet", "2026-12-19", { recurring_rule_id: "r1" }),
    entry("stare zlecenie", "2026-12-10", { recurring_rule_id: "r1" }),
    entry("na karcie", TODAY, { account_id: "card" }),
    entry("bez kategorii", TODAY, { category_id: null }),
    entry("", TODAY, { id: "wypłata", description: null, category_id: "pay" }),
    // Część wróciła, ale bank rozlicza całą zapłaconą kwotę.
    entry("do znajomego", "2026-12-18", { friend_transfer_id: "f1", amount: 20, refunded: 30 }),
  ],
  refunds: [refund("zwrot", "2026-12-20", "card"), refund("stary zwrot", "2026-12-10", "card")],
  transfers: [transfer("piątek", "2026-12-18"), transfer("dawno", "2026-12-01")],
};
const titles = (index: number) => settlingItems(accounts[index], details).map(({ title, amount }) => [title, amount]);

describe("co bank mógł jeszcze nie rozliczyć", () => {
  it("wszystko z dziś, a ze starszych tylko zlecenia, transfery i przelewy ze znajomymi", () => {
    expect(titles(0)).toEqual([
      ["kawa", -7_900],
      ["Wynagrodzenie", 7_900],
      ["Internet", -7_900],
      ["do znajomego", -5_000],
      // Opłata jest osobnym wpisem, więc tu jest sama kwota transferu.
      ["Konto główne → Revolut", -30_000],
    ]);
  });

  it("transfer po drugiej stronie i zwrot to wpływ", () => {
    expect(titles(1)).toEqual([
      ["na karcie", -7_900],
      ["Zwrot: Kolacja", 4_000],
      ["Konto główne → Revolut", 30_000],
    ]);
  });

  it("wpłata na cel ma jego nazwę, a odłożenie na tym samym koncie niczego nie przesuwa", () => {
    const goal = { id: "g", name: "Wakacje", icon: null };
    const moves = {
      ...details,
      entries: [],
      refunds: [],
      transfers: [
        { ...transfer("na cel", TODAY), goal },
        { ...transfer("na miejscu", TODAY), to_account_id: "main", goal },
      ],
    };
    const items = settlingItems(accounts[0], moves);
    expect(items.map(({ id, title, amount }) => [id, title, amount])).toEqual([
      ["na cel", "Wpłata na cel: Wakacje", -30_000],
    ]);
  });

  it("dolicza tylko to, co odznaczono", () => {
    const items = settlingItems(accounts[0], details);
    expect(pendingTotal(items, new Set())).toBe(0);
    expect(pendingTotal(items, new Set(["Internet", "piątek", "nie ma takiego"]))).toBe(-37_900);
  });
});
