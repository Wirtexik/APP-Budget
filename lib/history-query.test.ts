import { describe, expect, it } from "vitest";

import type { Account } from "@/lib/accounts";
import type { Category, Entry } from "@/lib/budget";
import {
  EMPTY_QUERY,
  expensesHref,
  filterCount,
  historyParams,
  historyQueryFromParams,
  isDateKey,
  isNarrowed,
  isPlain,
  knownAccount,
  onlyTransfers,
  periodPresets,
  selectGroups,
  selectRefunds,
  selectTransfers,
  sliceRows,
  wholeDays,
  type HistoryQuery,
  type Slice,
} from "@/lib/history-query";
import { mergeRows, type HistoryRow } from "@/lib/history-rows";
import type { RefundDetails } from "@/lib/refunds";
import type { Transfer } from "@/lib/transfers";

const FOOD = "11111111-1111-4111-8111-111111111111";
const PAY = "22222222-2222-4222-8222-222222222222";
const byId = new Map<string, Category>([
  [FOOD, { id: FOOD, name: "Jedzenie", type: "wydatek" }],
  [PAY, { id: PAY, name: "Premia", type: "przychod" }],
]);

let n = 0;
const entry = (date: string, amount: number, description = "Obiad", category_id = FOOD): Entry => ({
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
const MAIN = "33333333-3333-4333-8333-333333333333";
const CARD = "44444444-4444-4444-8444-444444444444";
const CASH = "55555555-5555-4555-8555-555555555555";
const account = (id: string, name: string, is_main = false): Account => ({
  id,
  name,
  kind: "bank",
  icon: null,
  color: null,
  is_main,
  is_hidden: false,
  opening_date: "2026-12-01",
  opening_at: null,
  opening_complete: false,
});
const accounts = [account(MAIN, "Konto główne", true), account(CARD, "Revolut"), account(CASH, "Gotówka")];
const transfer = (date: string, amount: number, from_account_id: string, to_account_id: string, description: string | null = null): Transfer => ({
  id: `p${++n}`,
  from_account_id,
  to_account_id,
  amount,
  date,
  description,
  created_at: `${date}T10:00:00Z`,
  fee: null,
  from_moment: null,
  to_moment: null,
  goal: null,
  goal_out: false,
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
const totals = (q: HistoryQuery, merge = true) =>
  mergeRows(selectGroups(LIST, byId, q, merge), [], q.sort).map((row) => row.total);

describe("adres", () => {
  it("odczytuje i zapisuje pełne zapytanie bez strat", () => {
    const params = new URLSearchParams(
      `q=kawa&typ=wydatek&stale=1&cat=${FOOD}&sort=amount_desc&od=2026-12-01&do=2026-12-31&min=10&max=50,5`
    );
    const parsed = historyQueryFromParams(params);
    expect(parsed).toMatchObject({ from: "2026-12-01", to: "2026-12-31", min: 1000, max: 5050 });
    expect(historyQueryFromParams(historyParams(parsed))).toEqual(parsed);
  });

  it("zapisuje konto i same transfery", () => {
    const params = new URLSearchParams(`typ=transfer&konto=${CARD}`);
    const parsed = historyQueryFromParams(params);
    expect(parsed).toEqual(query({ transfersOnly: true, accountId: CARD }));
    expect(historyParams(parsed).toString()).toBe(params.toString());
    expect(historyQueryFromParams(new URLSearchParams("konto=1);drop"))).toEqual(EMPTY_QUERY);
    expect([filterCount(parsed), isPlain(parsed)]).toEqual([2, false]);
  });

  it("konto, którego już nie ma, nie zostawia pustej listy bez wyjaśnienia", () => {
    expect(knownAccount(query({ accountId: CARD }), accounts).accountId).toBe(CARD);
    expect(knownAccount(query({ accountId: FOOD }), accounts)).toEqual(EMPTY_QUERY);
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

describe("expensesHref", () => {
  it("otwiera wydatki z podanych dni, także z kategorią i opisem", () => {
    const range = { from: "2026-12-01", to: "2026-12-31" };
    const read = (href: string) => historyQueryFromParams(new URLSearchParams(href.split("?")[1]));
    expect(expensesHref(range).startsWith("/transakcje?")).toBe(true);
    expect(read(expensesHref(range))).toEqual({ ...EMPTY_QUERY, type: "wydatek", ...range });
    expect(read(expensesHref(range, { categoryIds: [FOOD], query: "Kawa" }))).toMatchObject({
      categoryIds: [FOOD],
      query: "Kawa",
    });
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

  it("przy samych transferach nie ma żadnych wpisów", () => {
    expect(totals(onlyTransfers(query({ type: "wydatek", categoryIds: [FOOD] })))).toEqual([]);
  });
});

describe("selectRefunds", () => {
  const refund = (date: string, amount: number, account_id: string, expense: string): RefundDetails => ({
    id: `r${++n}`,
    date,
    amount,
    account_id,
    expense,
    expense_id: "x",
    friend_transfer_id: "f",
    moment: null,
    friend: "kuba",
    created_at: date,
  });
  const refunds = [refund("2026-12-22", 50, CASH, "Kolacja"), refund("2026-12-10", 12, MAIN, "Taksówka")];
  const found = (patch: Partial<HistoryQuery>) =>
    selectRefunds(refunds, { ...EMPTY_QUERY, ...patch }).map((row) => row.total);

  it("szuka po wydatku, loginie i słowie „zwrot”, a zawęża kontem, datą i kwotą", () => {
    expect([found({}), found({ query: "zwrot" }), found({ query: "kub" })]).toEqual(Array(3).fill([5_000, 1_200]));
    expect(found({ query: "taksowka" })).toEqual([1_200]);
    expect(found({ accountId: CASH })).toEqual([5_000]);
    expect(found({ to: "2026-12-15" })).toEqual([1_200]);
    expect(found({ min: 2_000 })).toEqual([5_000]);
  });

  it("nie ma ich wśród samych wydatków, przychodów, kategorii, zleceń ani transferów", () => {
    const narrowed: Partial<HistoryQuery>[] = [{ type: "wydatek" }, { type: "przychod" }, { categoryIds: [FOOD] }, { recurring: true }, { transfersOnly: true }];
    expect(narrowed.flatMap(found)).toEqual([]);
  });
});

describe("selectTransfers", () => {
  const moves = [
    transfer("2026-12-22", 500, MAIN, CARD, "Na święta"),
    transfer("2026-12-18", 200, MAIN, CASH),
    transfer("2026-11-15", 300, CARD, MAIN),
  ];
  const found = (q: HistoryQuery) => selectTransfers(moves, accounts, q).map((row) => row.total);

  it("filtruje po koncie z obu stron, datach i kwocie", () => {
    expect(found(EMPTY_QUERY)).toEqual([50000, 20000, 30000]);
    expect(found(query({ accountId: CARD }))).toEqual([50000, 30000]);
    expect(found(query({ from: "2026-12-18", to: "2026-12-22", max: 20000 }))).toEqual([20000]);
  });

  it("szuka w opisie, nazwach kont i słowie „transfer”", () => {
    expect(found(query({ query: "swieta" }))).toEqual([50000]);
    expect(found(query({ query: "gotow" }))).toEqual([20000]);
    expect(found(query({ query: "transfer revolut" }))).toEqual([50000, 30000]);
    expect(found(query({ query: "kawa" }))).toEqual([]);
  });

  it("wpłatę na cel znajduje po nazwie celu i po koncie", () => {
    const deposit = { ...transfer("2026-12-20", 500, MAIN, CARD), goal: { id: "g", name: "Wakacje", icon: null } };
    const found = (text: string) => selectTransfers([deposit], accounts, query({ query: text })).length;
    expect(["wakacje", "cel", "wpłata", "revolut", "laptop"].map(found)).toEqual([1, 1, 1, 1, 0]);
  });

  it("znika przy filtrach, które go nie dotyczą, a „Transfery” takie filtry czyści", () => {
    expect(found(query({ type: "wydatek" }))).toEqual([]);
    expect(found(query({ recurring: true }))).toEqual([]);
    expect(found(query({ categoryIds: [FOOD] }))).toEqual([]);
    expect(found(onlyTransfers(query({ type: "wydatek", recurring: true, categoryIds: [FOOD] })))).toHaveLength(3);
  });
});

describe("strony", () => {
  const rows = [entry("2026-12-03", 1, "a"), entry("2026-12-02", 2, "b"), entry("2026-12-02", 3, "c"), entry("2026-12-01", 4, "d")];
  const moves = [transfer("2026-12-02", 9, MAIN, CARD)];
  const collect = (q: HistoryQuery, size: number, transfers: Transfer[] = []) => {
    const list = mergeRows(selectGroups(rows, byId, q, true), selectTransfers(transfers, accounts, q), q.sort);
    const pages: number[][] = [];
    for (let cursor: string | null = null, i = 0; i < 9; i++) {
      const page: Slice<HistoryRow> = sliceRows(list, q, cursor, size);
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

  it("transfer trafia na stronę swojego dnia, a przy kwocie na swoje miejsce", () => {
    expect(collect(EMPTY_QUERY, 2, moves)).toEqual([[100, 200, 300, 900], [400]]);
    expect(collect(query({ sort: "amount_desc" }), 3, moves)).toEqual([[900, 400, 300], [200, 100]]);
  });

  it("porcja z bazy odkłada niepełny dzień", () => {
    expect(wholeDays(rows, 3)).toEqual({ items: [rows[0], rows[1], rows[2], rows[3]].filter((t) => t.date !== "2026-12-01"), next: "2026-12-02" });
    expect(wholeDays(rows.slice(0, 3), 3)).toEqual({ items: [rows[0]], next: "2026-12-03" });
    expect(wholeDays(rows, 5)).toEqual({ items: rows, next: null });
    expect(wholeDays(rows.slice(1, 3), 2)).toBeNull();
  });
});
