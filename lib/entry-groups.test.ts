import { describe, expect, it } from "vitest";

import type { Category, Entry } from "@/lib/budget";
import { groupDescription, groupEntries, signedTotal } from "@/lib/entry-groups";

const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "food2", name: "jedzenie ", type: "wydatek" },
  { id: "pay", name: "Premia", type: "przychod" },
  { id: "piggy", name: "Skarbonka", type: "wydatek" },
  { id: "broke", name: "Ze skarbonki", type: "przychod" },
];
const byId = new Map(categories.map((c) => [c.id, c]));

let n = 0;
const entry = (date: string, amount: number, description: string | null, category_id: string | null = "food"): Entry => ({
  id: `t${++n}`,
  date,
  amount,
  description,
  category_id,
  created_at: `${date}T10:00:00Z`,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
});

describe("groupEntries", () => {
  it("łączy ten sam dzień, kategorię i opis bez względu na pisownię", () => {
    const list = [
      entry("2026-12-23", 14.5, "Kawa"),
      entry("2026-12-23", 186.4, "Lidl"),
      entry("2026-12-23", 14.5, " kawa "),
      entry("2026-12-23", 16.1, "KAWA", "food2"),
    ];
    const groups = groupEntries(list, byId, true);
    expect(groups.map((g) => [g.entries.length, g.total])).toEqual([[3, 4510], [1, 18640]]);
    expect(groups[0].entries.map((t) => t.id)).toEqual([list[0].id, list[2].id, list[3].id]);
  });

  it("nazwa wiersza woli zapis z wielkiej litery, bez względu na kolejność", () => {
    const name = (...texts: (string | null)[]) =>
      groupDescription(groupEntries(texts.map((t) => entry("2026-12-23", 1, t)), byId, true)[0]);
    expect([name("kawa ", "Kawa"), name("Kawa", "kawa"), name("kawa", "kawa"), name(null)]).toEqual(["Kawa", "Kawa", "kawa", ""]);
  });

  it("nie łączy innych dni, kategorii ani opisów", () => {
    const list = [
      entry("2026-12-23", 10, "Kawa"),
      entry("2026-12-22", 10, "Kawa"),
      entry("2026-12-23", 10, "Kawa mrożona"),
      entry("2026-12-23", 10, "Kawa", "pay"),
      entry("2026-12-23", 10, "Kawa", null),
    ];
    expect(groupEntries(list, byId, true)).toHaveLength(5);
  });

  it("łączy takie same wpisy z różnych kont", () => {
    const list = [
      { ...entry("2026-12-23", 14.5, "Kawa"), account_id: "revolut" },
      { ...entry("2026-12-23", 16, "Kawa"), account_id: null },
    ];
    expect(groupEntries(list, byId, true).map((g) => g.total)).toEqual([3050]);
  });

  it("nie łączy wpisów, z których coś wróciło, ani przelewów ze znajomymi", () => {
    const list = [
      entry("2026-12-23", 10, "Kawa"),
      { ...entry("2026-12-23", 5, "Kawa"), refunded: 5 },
      { ...entry("2026-12-23", 10, "Kawa"), friend_transfer_id: "f" },
      entry("2026-12-23", 10, "Kawa"),
    ];
    // Suma jest po zwrocie, bo tyle ta kawa kosztowała.
    expect(groupEntries(list, byId, true).map((g) => g.total)).toEqual([2000, 500, 1000]);
  });

  it("bez opisu łączy po samej kategorii", () => {
    const list = [entry("2026-12-23", 5, null), entry("2026-12-23", 7, ""), entry("2026-12-23", 9, "Bułka")];
    expect(groupEntries(list, byId, true).map((g) => g.total)).toEqual([1200, 900]);
  });

  it("wyłączone łączenie zostawia każdy wpis osobno", () => {
    const list = [entry("2026-12-23", 5, "Kawa"), entry("2026-12-23", 5, "Kawa")];
    expect(groupEntries(list, byId, false).map((g) => g.key)).toEqual(list.map((t) => t.id));
  });

  it("sumuje w groszach, bez błędów zmiennoprzecinkowych", () => {
    const [group] = groupEntries([entry("2026-12-23", 0.1, "x"), entry("2026-12-23", 0.2, "x")], byId, true);
    expect(group.total).toBe(30);
  });
});

describe("signedTotal", () => {
  it("wpisy skarbonki stoją na liście, ale nie wchodzą do sum", () => {
    const list = [entry("2026-12-23", 50, null, "piggy"), entry("2026-12-23", 300, null, "broke")];
    const groups = groupEntries(list, byId, true);
    expect(groups.map((g) => [g.type, g.total, signedTotal(g)])).toEqual([[null, 5_000, 0], [null, 30_000, 0]]);
  });

  it("wydatek jest ujemny, a wpis bez kategorii nie liczy się wcale", () => {
    const groups = groupEntries(
      [
        entry("2026-12-23", 800, "Premia", "pay"),
        entry("2026-12-23", 50, "Obiad"),
        entry("2026-12-23", 999, "?", null),
      ],
      byId,
      true
    );
    expect(groups.map(signedTotal)).toEqual([80000, -5000, 0]);
  });
});
