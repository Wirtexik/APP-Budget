import { describe, expect, it } from "vitest";

import { totalsOn } from "@/lib/accounts";
import type { Category } from "@/lib/budget";
import {
  goalAmounts,
  goalDeadline,
  goalMissing,
  goalPercent,
  goalStatus,
  goalsAfter,
  monthSavings,
  moveMessage,
  nearestGoal,
  openGoals,
  reservedOn,
  savedGoals,
  savedOn,
  savingChanges,
  type Goal,
  type SavedGoal,
} from "@/lib/goals";
import type { Transfer } from "@/lib/transfers";

const TODAY = "2026-12-23";
const plain = (text: string | null) => text && text.replace(/\s/g, " ");

const goal = (id: string, patch: Partial<Goal> = {}): Goal => ({
  id,
  name: id,
  icon: null,
  target: 6000,
  deadline: null,
  account_id: "savings",
  opening_amount: 0,
  closed_on: null,
  is_piggy: false,
  created_at: "2026-01-01T10:00:00Z",
  ...patch,
});
const saved = (id: string, amount: number, patch: Partial<Goal> = {}): SavedGoal => ({
  ...goal(id, patch),
  saved: amount,
});
let n = 0;
const move = (goalId: string, amount: number, date = TODAY, goal_out = false): Transfer => ({
  id: `m${++n}`,
  from_account_id: "main",
  to_account_id: "savings",
  amount,
  date,
  description: null,
  created_at: `${date}T10:00:00Z`,
  from_moment: null,
  to_moment: null,
  fee: null,
  goal: { id: goalId, name: goalId, icon: null },
  goal_out,
});

describe("ile jest w celu", () => {
  it("kwota na start, wpłaty i wypłaty, w groszach; skarbonka na końcu", () => {
    const goals = [goal("Skarbonka", { is_piggy: true, target: null }), goal("a", { opening_amount: 0.1 }), goal("b")];
    const moves = [move("a", 0.2), move("a", 500), move("a", 100.05, TODAY, true), move("b", 7)];
    expect(savedGoals(goals, moves, 35_000).map((g) => [g.id, g.saved])).toEqual([
      ["a", 40_025],
      ["b", 700],
      ["Skarbonka", 35_000],
    ]);
  });

  it("po zapisie zastępuje poprzednią wersję wpłaty, także na innym celu", () => {
    const goals = [saved("a", 50_000), saved("b", 0)];
    const amounts = (list: SavedGoal[]) => list.map((g) => g.saved);
    expect(amounts(goalsAfter(goals, null, { amount: 20, goal: { id: "a", out: false } }))).toEqual([52_000, 0]);
    expect(amounts(goalsAfter(goals, null, { amount: 20, goal: { id: "a", out: true } }))).toEqual([48_000, 0]);
    expect(amounts(goalsAfter(goals, move("a", 100), { amount: 30, goal: { id: "b", out: false } }))).toEqual([40_000, 3_000]);
    expect(amounts(goalsAfter(goals, null, { amount: 20, goal: null }))).toEqual([50_000, 0]);
  });

  it("liczy, ile z konta jest odłożone", () => {
    const goals = [saved("a", 50_000), saved("b", 3_000), saved("c", 900, { account_id: "main" }), saved("p", 700, { account_id: null, is_piggy: true })];
    expect([reservedOn(goals, "savings"), reservedOn(goals, "main"), reservedOn(goals, "inne")]).toEqual([53_000, 900, 0]);
  });
});

describe("opis celu", () => {
  it("procent zaokrągla w dół, żeby 100% znaczyło, że nic nie brakuje", () => {
    expect([420_000, 599_999, 600_000, 660_000].map((amount) => goalPercent(saved("a", amount)))).toEqual([70, 99, 100, 110]);
    expect(goalPercent(saved("a", 100, { target: null }))).toBeNull();
  });

  it("mówi, ile brakuje", () => {
    expect(plain(goalStatus(saved("a", 420_000)))).toBe("brakuje 1 800 zł");
    expect(plain(goalStatus(saved("a", 599_950)))).toBe("brakuje 0,50 zł");
    expect(goalStatus(saved("a", 700_000))).toBe("cel osiągnięty");
    expect(goalStatus(saved("a", 100, { target: null }))).toBeNull();
    expect(goalMissing(saved("a", 700_000))).toBe(0);
  });

  it("podaje obie kwoty, a bez celu samą zawartość", () => {
    expect(plain(goalAmounts(saved("a", 420_000)))).toBe("4 200 z 6 000 zł");
    expect(plain(goalAmounts(saved("a", 35_050, { target: null })))).toBe("350,50 zł");
  });

  it("przelicza termin na miesięczną wpłatę", () => {
    const hint = (amount: number, deadline: string | null, target: number | null = 6000) =>
      plain(goalDeadline(saved("a", amount, { deadline, target }), TODAY));
    // Grudzień i sześć miesięcy: 1 800 zł / 7, w górę do złotówki.
    expect(hint(420_000, "2027-07-01")).toBe("do 1 lipca 2027, po 258 zł miesięcznie");
    expect(hint(420_000, "2027-01-10")).toBe("do 10 stycznia 2027");
    expect(hint(420_000, "2026-12-31")).toBe("do 31 grudnia");
    expect(hint(420_000, "2026-12-01")).toBe("termin minął 1 grudnia");
    expect(hint(600_000, "2026-12-01")).toBe("do 1 grudnia");
    expect(hint(420_000, "2027-07-01", null)).toBe("do 1 lipca 2027");
    expect(hint(420_000, null)).toBeNull();
  });

  it("po wpłacie mówi, ile już jest, a po wypłacie, ile zostało", () => {
    expect(plain(moveMessage(saved("Wakacje", 470_000), false))).toBe("Wakacje: 4 700 z 6 000 zł");
    expect(plain(moveMessage(saved("Wakacje", 600_000), false))).toBe("Cel Wakacje osiągnięty: 6 000 z 6 000 zł");
    expect(plain(moveMessage(saved("Wakacje", 370_000), true))).toBe("Wypłacono z celu Wakacje. Zostało w nim 3 700 zł.");
  });
});

describe("wybór celu", () => {
  it("podpowiada ten, któremu najmniej brakuje, bez osiągniętych, zakończonych i bez kwoty", () => {
    const goals = [
      saved("poduszka", 484_000, { target: 10_000 }),
      saved("wakacje", 420_000),
      saved("gotowy", 600_000),
      saved("dawny", 599_000, { closed_on: "2026-12-01" }),
      saved("Skarbonka", 5_000, { target: null, is_piggy: true }),
    ];
    expect(nearestGoal(goals)?.id).toBe("wakacje");
    expect(nearestGoal([goals[2], goals[3], goals[4]])).toBeNull();
    expect(openGoals(goals)).toHaveLength(4);
  });
});

describe("odłożona suma w czasie", () => {
  const byId = new Map<string, Category>([
    ["in", { id: "in", name: "Skarbonka", type: "wydatek" }],
    ["out", { id: "out", name: "Ze skarbonki", type: "przychod" }],
    ["food", { id: "food", name: "Jedzenie", type: "wydatek" }],
  ]);
  const entry = (category_id: string | null, amount: number, date: string) => ({ category_id, amount, date });
  const changes = savingChanges(
    [move("a", 500, "2026-12-05"), move("a", 200, "2026-12-20", true), move("b", 300, "2026-11-10")],
    [
      entry("in", 50, "2026-12-10"),
      entry("out", 400, "2026-12-15"),
      entry("food", 999, "2026-12-15"),
      entry(null, 999, "2026-12-15"),
      // Zaplanowane wrzucenie jeszcze nic nie zmienia.
      entry("in", 70, "2026-12-28"),
    ],
    "p",
    byId,
    TODAY
  );

  it("razem z wpisami skarbonki, bez zaplanowanych", () => {
    expect(changes).toHaveLength(5);
    expect(monthSavings(changes, TODAY)).toEqual({ paidIn: 55_000, net: -5_000 });
    expect(monthSavings(changes, "2026-11-30")).toEqual({ paidIn: 30_000, net: 30_000 });
    expect(monthSavings(changes, TODAY, "2026-11-01")).toEqual({ paidIn: 85_000, net: 25_000 });
  });

  it("każdy cel ma swoje zmiany", () => {
    const days = ["2026-12-04", "2026-12-19", TODAY];
    const on = (id: string, amount: number) => days.map((day) => savedOn(saved(id, amount), changes, day));
    expect(on("a", 40_000)).toEqual([10_000, 60_000, 40_000]);
    expect(on("p", 5_000)).toEqual([40_000, 5_000, 5_000]);
  });

  it("wstecz odejmuje późniejsze wpłaty i oddaje wypłaty", () => {
    expect(totalsOn(["2026-10-31", "2026-11-30", "2026-12-12", TODAY], 100_000, changes)).toEqual([
      75_000, 105_000, 160_000, 100_000,
    ]);
  });
});
