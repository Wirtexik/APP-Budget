import { describe, expect, it } from "vitest";

import type { CategoryType } from "@/lib/budget";
import type { EntryGroup } from "@/lib/entry-groups";
import { daySections, mergeRows, summarize } from "@/lib/history-rows";
import type { TransferRow } from "@/lib/transfers";

const group = (date: string, total: number, type: CategoryType | null = "wydatek"): EntryGroup => ({
  key: `${date}:${total}`,
  date,
  type,
  total,
  entries: [
    {
      id: "t",
      amount: total / 100,
      date,
      description: null,
      category_id: null,
      created_at: date,
      recurring_rule_id: null,
      account_id: null,
      transfer_id: null,
    },
  ],
});
const transfer = (date: string, total: number): TransferRow => ({
  key: `transfer:${date}`,
  date,
  total,
  transfer: {
    id: "p",
    from_account_id: "a",
    to_account_id: "b",
    amount: total / 100,
    date,
    description: null,
    created_at: date,
    fee: null,
  },
});

const groups = [
  group("2026-12-23", 80_000, "przychod"),
  group("2026-12-23", 5_000),
  group("2026-12-23", 99_900, null),
  group("2026-12-21", 2_000),
];
const moves = [transfer("2026-12-23", 30_000), transfer("2026-12-22", 50_000)];

describe("lista z transferami", () => {
  it("transfer stoi pod wpisami swojego dnia i nie zmienia sumy dnia", () => {
    const sections = daySections(mergeRows(groups, moves, null));
    expect(sections.map(({ date, total, rows }) => [date, total, rows.length])).toEqual([
      ["2026-12-23", 75_000, 4],
      // Dzień z samym transferem też jest na liście, ale bez sumy.
      ["2026-12-22", null, 1],
      ["2026-12-21", -2_000, 1],
    ]);
    expect(sections[0].rows.at(-1)).toBe(moves[0]);
  });

  it("układa po dacie rosnąco i po kwocie", () => {
    const dates = mergeRows([...groups].reverse(), [...moves].reverse(), "date_asc").map((r) => r.date);
    expect(dates).toEqual([...dates].sort());
    expect(mergeRows(groups, moves, "amount_asc").map((r) => r.total)).toEqual([
      2_000, 5_000, 30_000, 50_000, 80_000, 99_900,
    ]);
  });

  it("w podsumowaniu transfery są tylko policzone", () => {
    expect(summarize(mergeRows(groups, moves, null))).toEqual({
      entries: 4,
      transfers: 2,
      income: 80_000,
      expenses: 7_000,
    });
  });
});
