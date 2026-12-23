import { describe, expect, it } from "vitest";

import type { Category, Transaction } from "@/lib/budget";
import {
  EMPTY_QUERY,
  filterCount,
  historyParams,
  historyQueryFromParams,
  isDateKey,
  isNarrowed,
  isPlain,
  periodPresets,
  selectGroups,
  sliceGroups,
  summarize,
  wholeDays,
  type HistoryQuery,
} from "@/lib/history-query";

const FOOD = "11111111-1111-4111-8111-111111111111";
const PAY = "22222222-2222-4222-8222-222222222222";
const byId = new Map<string, Category>([
  [FOOD, { id: FOOD, name: "Jedzenie", type: "wydatek" }],
  [PAY, { id: PAY, name: "Premia", type: "przychod" }],
]);

let n = 0;
const entry = (date: string, amount: number, description = "Obiad", category_id = FOOD): Transaction => ({
  id: `t${++n}`,
  date,
  amount,
  description,
  category_id,
  created_at: `${date}T10:00:00Z`,
  recurring_rule_id: null,
});
const query = (patch: Partial<HistoryQuery>): HistoryQuery => ({ ...EMPTY_QUERY, ...patch });

// Od najnowszych, jak z bazy.
const LIST = [
  entry("2026-12-23", 15, "Kawa"),
  entry("2026-12-23", 15, "kawa"),
  entry("2026-12-23", 15, "Kawa"),
  entry("2026-12-22", 30),
  entry("2026-12-21", 800, "Święta", PAY),
  entry("2026-11-30", 42.5),
];
const totals = (q: HistoryQuery, merge = true) => selectGroups(LIST, byId, q, merge).map((g) => g.total);

describe("adres", () => {
  it("odczytuje i zapisuje pełne zapytanie bez strat", () => {
    const params = new URLSearchParams(
      `q=kawa&typ=wydatek&stale=1&cat=${FOOD}&sort=amount_desc&od=2026-12-01&do=2026-12-31&min=10&max=50,5`
    );
    const parsed = historyQueryFromParams(params);
    expect(parsed).toMatchObject({ from: "2026-12-01", to: "2026-12-31", min: 1000, max: 5050 });
    expect(historyQueryFromParams(historyParams(parsed))).toEqual(parsed);
  });

  it("pomija błędne wartości i odwraca zamieniony zakres", () => {
    const parsed = historyQueryFromParams(
      new URLSearchParams("od=2026-12-31&do=2026-12-01&min=-5&max=abc&cat=1);drop&sort=xyz")
    );
    expect(parsed).toEqual(query({ from: "2026-12-01", to: "2026-12-31" }));
    expect(historyQueryFromParams(new URLSearchParams("od=2026-02-30"))).toEqual(EMPTY_QUERY);
  });

  it("domyślna kolejność nie trafia do adresu", () => {
    expect(historyQueryFromParams(new URLSearchParams("sort=date_desc"))).toEqual(EMPTY_QUERY);
    expect(historyParams(EMPTY_QUERY).toString()).toBe("");
  });

  it("rozpoznaje daty z kalendarza", () => {
    expect(["2026-02-28", "2028-02-29"].every(isDateKey)).toBe(true);
    expect(["2026-02-29", "2026-13-01", "26-1-1", ""].some(isDateKey)).toBe(false);
  });

  it("liczy filtry: zakres to jeden, szukanie i sortowanie osobno", () => {
    expect(filterCount(query({ from: "2026-01-01", to: "2026-02-01", min: 1, categoryIds: [FOOD, PAY] }))).toBe(4);
    expect(isNarrowed(query({ query: "kawa" }))).toBe(true);
    expect(isNarrowed(query({ sort: "amount_desc" }))).toBe(false);
    expect([isPlain(EMPTY_QUERY), isPlain(query({ sort: "date_asc" })), isPlain(query({ query: "a" }))]).toEqual([true, false, false]);
  });
});

describe("periodPresets", () => {
  it("liczy pełne miesiące i lata, także przez granicę roku", () => {
    expect(periodPresets("2027-01-15").map((p) => [p.from, p.to])).toEqual([
      ["2027-01-01", "2027-01-31"],
      ["2026-12-01", "2026-12-31"],
      ["2027-01-01", "2027-12-31"],
      ["2026-01-01", "2026-12-31"],
    ]);
    expect(periodPresets("2028-03-31")[1]).toMatchObject({ from: "2028-02-01", to: "2028-02-29" });
  });
});

describe("selectGroups", () => {
  it("filtruje po dacie włącznie z końcami", () => {
    expect(totals(query({ from: "2026-12-21", to: "2026-12-22" }))).toEqual([3000, 80000]);
  });

  it("zakres kwot dotyczy sumy wiersza, a bez łączenia – pojedynczego wpisu", () => {
    expect(totals(query({ min: 4000, max: 5000 }))).toEqual([4500, 4250]);
    expect(totals(query({ min: 4000, max: 5000 }), false)).toEqual([4250]);
  });

  it("sortuje po sumie wiersza i po dacie rosnąco", () => {
    expect(totals(query({ sort: "amount_desc" }))).toEqual([80000, 4500, 4250, 3000]);
    expect(totals(query({ sort: "date_asc" }))).toEqual([4250, 80000, 3000, 4500]);
  });

  it("szuka początków wyrazów bez polskich znaków i nie zmienia wejścia", () => {
    const before = LIST.map((t) => t.id);
    expect(totals(query({ query: "swie" }))).toEqual([80000]);
    totals(query({ sort: "date_asc" }));
    expect(LIST.map((t) => t.id)).toEqual(before);
  });

  it("podsumowuje wpisy, przychody i wydatki", () => {
    expect(summarize(selectGroups(LIST, byId, EMPTY_QUERY, true))).toEqual({ entries: 6, income: 80000, expenses: 11750 });
  });
});

describe("strony", () => {
  const rows = [entry("2026-12-03", 1, "a"), entry("2026-12-02", 2, "b"), entry("2026-12-02", 3, "c"), entry("2026-12-01", 4, "d")];
  const collect = (q: HistoryQuery, size: number) => {
    const groups = selectGroups(rows, byId, q, true);
    const pages: number[][] = [];
    for (let cursor: string | null = null, i = 0; i < 9; i++) {
      const page = sliceGroups(groups, q, cursor, size);
      pages.push(page.items.map((g) => g.total));
      if (!page.next) break;
      cursor = page.next;
    }
    return pages;
  };

  it("nie rozcina dnia i niczego nie gubi", () => {
    expect(collect(EMPTY_QUERY, 2)).toEqual([[100, 200, 300], [400]]);
    expect(collect(query({ sort: "date_asc" }), 1)).toEqual([[400], [300, 200], [100]]);
  });

  it("przy kwocie dzieli po wierszach", () => {
    expect(collect(query({ sort: "amount_desc" }), 3)).toEqual([[400, 300, 200], [100]]);
  });

  it("porcja z bazy odkłada niepełny dzień", () => {
    expect(wholeDays(rows, 3)).toEqual({ items: [rows[0], rows[1], rows[2], rows[3]].filter((t) => t.date !== "2026-12-01"), next: "2026-12-02" });
    expect(wholeDays(rows.slice(0, 3), 3)).toEqual({ items: [rows[0]], next: "2026-12-03" });
    expect(wholeDays(rows, 5)).toEqual({ items: rows, next: null });
    expect(wholeDays(rows.slice(1, 3), 2)).toBeNull();
  });
});
