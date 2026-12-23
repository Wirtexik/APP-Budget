import { describe, expect, it } from "vitest";

import type { CategoryType } from "@/lib/budget";
import type { EntryGroup } from "@/lib/entry-groups";
import { daySections, mergeRows, summarize } from "@/lib/history-rows";
import type { RefundRow } from "@/lib/refunds";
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
      friend_transfer_id: null,
      refunded: 0,
      moment: null,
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
    from_moment: null,
    to_moment: null,
    goal: null,
    goal_out: false,
  },
});

const refund: RefundRow = {
  key: "refund",
  date: "2026-12-22",
  total: 4_000,
  refund: {
    id: "r",
    expense_id: "t",
    account_id: "a",
    amount: 40,
    date: "2026-12-22",
    friend_transfer_id: "f",
    moment: null,
    created_at: "2026-12-22",
    expense: "Kolacja",
    friend: "kuba",
  },
};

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

  it("dzień z samą skarbonką nie ma sumy zero", () => {
    expect(daySections([group("2026-12-20", 5_000, null)])[0].total).toBeNull();
  });

  it("układa po dacie rosnąco i po kwocie", () => {
    const dates = mergeRows([...groups].reverse(), [...moves].reverse(), "date_asc").map((r) => r.date);
    expect(dates).toEqual([...dates].sort());
    expect(mergeRows(groups, moves, "amount_asc").map((r) => r.total)).toEqual([
      2_000, 5_000, 30_000, 50_000, 80_000, 99_900,
    ]);
  });

  it("zwrot też nie wchodzi do sum, bo obniżył już swój wydatek", () => {
    const [, day] = daySections(mergeRows(groups, [refund, ...moves], null));
    expect([day.date, day.total, day.rows]).toEqual(["2026-12-22", null, [refund, moves[1]]]);
  });

  it("w podsumowaniu transfery i zwroty są tylko policzone", () => {
    expect(summarize(mergeRows(groups, [refund, ...moves], null))).toEqual({
      entries: 4,
      transfers: 2,
      refunds: 1,
      income: 80_000,
      expenses: 7_000,
    });
  });
});
