import { describe, expect, it } from "vitest";

import type { Account } from "@/lib/accounts";
import type { Category, Entry } from "@/lib/budget";
import {
  balanceLabel,
  calendarDays,
  calendarHref,
  calendarQuery,
  canMove,
  canShowMonth,
  chipOf,
  dayAfterKey,
  dotOf,
  firstPicked,
  monthGrid,
  plannedPayments,
  plannedSentence,
  shiftMonth,
  termFlow,
  termRows,
  withMoved,
  type CalendarRow,
} from "@/lib/calendar";
import { groupEntries, type EntryGroup } from "@/lib/entry-groups";
import type { Rule } from "@/lib/recurring-plan";
import { refundRow } from "@/lib/refunds";
import { transferRow, type Transfer } from "@/lib/transfers";

const TODAY = "2026-12-23";
const ACCOUNT = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "bills", name: "Rachunki", type: "wydatek" },
  { id: "pay", name: "Wynagrodzenie", type: "przychod" },
  { id: "piggy", name: "Skarbonka", type: "wydatek" },
  { id: "broke", name: "Ze skarbonki", type: "przychod" },
];
const byId = new Map(categories.map((c) => [c.id, c]));

const account = (id: string, patch: Partial<Account> = {}): Account => ({
  id,
  name: id,
  kind: "bank",
  icon: null,
  color: null,
  is_main: false,
  is_hidden: false,
  opening_date: "2026-12-01",
  opening_at: null,
  opening_complete: false,
  ...patch,
});
const accounts = [account("Konto główne", { is_main: true }), account("Revolut")];

let counter = 0;
const entry = (date: string, amount: number, category_id: string | null, patch: Partial<Entry> = {}): Entry => ({
  id: `wpis-${++counter}`,
  amount,
  date,
  description: null,
  category_id,
  created_at: `${date}T10:00:00+00:00`,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
  ...patch,
});
const groups = (...entries: Entry[]) => groupEntries(entries, byId, true);

const rule = (id: string, patch: Partial<Rule> = {}): Rule => ({
  id,
  category_id: "bills",
  account_id: null,
  amount: 79,
  description: "Internet",
  frequency: "monthly",
  interval_count: 1,
  start_date: "2026-01-24",
  end_date: null,
  max_occurrences: null,
  is_active: true,
  run_index: 11,
  occurrences_count: 11,
  next_run_date: "2026-12-24",
  created_at: "2026-01-01T10:00:00+00:00",
  ...patch,
});
const term = (rule_id: string, occurs_on: string, amount = 79) => ({
  rule_id,
  occurs_on,
  amount,
  category_id: "bills",
  description: "Internet",
});
const terms = (rules: Rule[], ...list: ReturnType<typeof term>[]) =>
  termRows(rules, list, byId, TODAY, "2027-01-03");

const transfer = (date: string, patch: Partial<Transfer> = {}): Transfer => ({
  id: `transfer-${++counter}`,
  from_account_id: "Konto główne",
  to_account_id: "Revolut",
  amount: 300,
  date,
  description: null,
  created_at: `${date}T10:00:00+00:00`,
  from_moment: null,
  to_moment: null,
  fee: null,
  goal: null,
  goal_out: false,
  ...patch,
});
const refund = refundRow({
  id: "zwrot",
  expense_id: "wpis",
  account_id: "Konto główne",
  amount: 50,
  date: "2026-12-15",
  friend_transfer_id: null,
  created_at: "2026-12-15T10:00:00+00:00",
  moment: null,
  expense: "Kolacja",
  friend: "kuba",
});

const days = (dates: string[], rows: CalendarRow[]) =>
  calendarDays(dates, rows, { today: TODAY, total: 0, changes: [], knownFrom: "2026-01-01" });

describe("miesiąc", () => {
  it("siatka to pełne tygodnie od poniedziałku", () => {
    const december = monthGrid("2026-12");
    expect([december.length, december[0], december.at(-1)]).toEqual([35, "2026-11-30", "2027-01-03"]);
    // Luty 2027 zaczyna się w poniedziałek i kończy w niedzielę, a maj 2027 zajmuje sześć tygodni.
    expect([monthGrid("2027-02").length, monthGrid("2027-05").length]).toEqual([28, 42]);
    // Zmiana czasu nie może zgubić ani powtórzyć dnia.
    for (const month of ["2027-03", "2027-10"]) {
      expect(new Set(monthGrid(month)).size).toBe(monthGrid(month).length);
    }
  });

  it("strzałki przechodzą przez granicę roku", () => {
    expect([shiftMonth("2026-12", 1), shiftMonth("2027-01", -1), shiftMonth("2026-12", -12)]).toEqual([
      "2027-01",
      "2026-12",
      "2025-12",
    ]);
  });

  it("naprzód sięga tak daleko, jak znane są terminy", () => {
    expect([canShowMonth("2027-11", TODAY), canShowMonth("2027-12", TODAY)]).toEqual([true, false]);
    // 1 grudnia siatka listopada wystaje poza rok o kilka dni.
    expect([canShowMonth("2027-10", "2026-12-01"), canShowMonth("2027-11", "2026-12-01")]).toEqual([true, false]);
    expect([canShowMonth("2000-01", TODAY), canShowMonth("1999-12", TODAY)]).toEqual([true, false]);
  });

  it("adres pamięta miesiąc i konto, a błędne wartości pomija", () => {
    const read = (search: string) => calendarQuery(new URLSearchParams(search), TODAY);
    const query = { month: "2027-01", accountId: ACCOUNT };
    expect(calendarHref(query, TODAY)).toBe(`/kalendarz?miesiac=2027-01&konto=${ACCOUNT}`);
    expect(read(calendarHref(query, TODAY).split("?")[1])).toEqual(query);
    const normal = { month: "2026-12", accountId: null };
    expect(calendarHref(normal, TODAY)).toBe("/kalendarz");
    for (const search of ["", "miesiac=2026-13", "miesiac=2031-01", "miesiac=0001-01", "konto=1;drop"]) {
      expect(read(search)).toEqual(normal);
    }
  });

  it("wybrany jest dzisiejszy dzień, a w innym miesiącu pierwszy", () => {
    expect([firstPicked("2026-12", TODAY), firstPicked("2027-01", TODAY)]).toEqual([TODAY, "2027-01-01"]);
  });

  it("strzałki na klawiaturze chodzą po siatce i nie wychodzą poza nią", () => {
    const dates = monthGrid("2026-12");
    const press = (from: string, key: string) => dayAfterKey(dates, from, key);
    expect(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].map((key) => press(TODAY, key))).toEqual([
      "2026-12-22",
      "2026-12-24",
      "2026-12-16",
      "2026-12-30",
      "2026-12-21",
      "2026-12-27",
    ]);
    expect([press("2026-11-30", "ArrowLeft"), press("2027-01-03", "ArrowDown"), press(TODAY, "Tab")]).toEqual([null, null, null]);
  });
});

describe("saldo dnia", () => {
  const source = {
    today: TODAY,
    total: 100_000,
    knownFrom: "2026-12-10",
    changes: [
      { date: "2026-12-12", amount: -2_000 },
      { date: TODAY, amount: -1_000 },
      { date: "2026-12-24", amount: -7_900 },
      { date: "2026-12-27", amount: 50_000 },
    ],
  };
  const balances = (...dates: string[]) => calendarDays(dates, [], source).map(({ balance }) => balance);

  it("do dziś liczy się wstecz, a dalej dochodzi to, co zaplanowane", () => {
    expect(balances("2026-12-11", "2026-12-12", "2026-12-22", TODAY)).toEqual([103_000, 101_000, 101_000, 100_000]);
    expect(balances("2026-12-24", "2026-12-26", "2026-12-27", "2027-01-03")).toEqual([92_100, 92_100, 142_100, 142_100]);
  });

  it("nie zmyśla salda sprzed pierwszej znanej kwoty", () => {
    expect(balances("2026-12-09", "2026-12-10")).toEqual([null, 103_000]);
  });

  it("dzisiejszy termin zmienia dopiero jutrzejsze saldo, bo nie jest jeszcze wpisem", () => {
    const [today, later] = terms([rule("r", { next_run_date: TODAY })], term("r", TODAY), term("r", "2026-12-28"));
    expect([termFlow(today, TODAY).date, termFlow(later, TODAY).date]).toEqual(["2026-12-24", "2026-12-28"]);
    expect(termFlow(later, TODAY)).toMatchObject({ amount: 79, refunded: 0, category_id: "bills", account_id: null });
  });

  it("podpis mówi, czy to saldo prawdziwe, czy przewidywane", () => {
    expect(["2026-12-22", TODAY, "2026-12-24"].map((date) => balanceLabel(date, TODAY))).toEqual([
      "Saldo na koniec dnia",
      "Saldo dziś",
      "Przewidywane saldo",
    ]);
  });
});

describe("terminy stałych płatności", () => {
  it("są od dziś do końca siatki, a zaległe zamieni we wpisy aplikacja", () => {
    const rows = terms([rule("r")], term("r", "2026-12-22"), term("r", "2026-12-24"), term("r", "2027-01-24"), term("brak", "2026-12-24"));
    expect(rows.map(({ key, total, nearest }) => [key, total, nearest])).toEqual([["r:2026-12-24", 7_900, true]]);
  });

  it("zapisać wcześniej da się tylko najbliższy", () => {
    const rows = terms([rule("r", { frequency: "weekly" })], term("r", "2026-12-24"), term("r", "2026-12-31"));
    expect(rows.map(({ nearest }) => nearest)).toEqual([true, false]);
  });
});

describe("wiersze dnia", () => {
  it("idą od największej kwoty, a transfery i zwroty są pod nimi", () => {
    const date = "2026-12-15";
    const rows = [
      transferRow(transfer(date, { amount: 5_000 })),
      refund,
      ...groups(entry(date, 14.5, "food", { description: "Kawa" }), entry(date, 232, "bills", { description: "Prąd" })),
    ];
    const [day] = days([date], rows);
    expect(day.rows.map((row) => chipOf(row, byId, accounts).title)).toEqual(["Prąd", "Kawa", "Transfer", "Zwrot: Kolacja"]);
  });

  it("w skrócie jest liczba takich samych i kwota zapłacona, bo tyle zeszło z konta", () => {
    const [coffee] = groups(entry(TODAY, 14.5, "food", { description: "kawa" }), entry(TODAY, 16, "food", { description: "Kawa" }));
    expect(chipOf(coffee, byId, accounts)).toEqual({ title: "Kawa", count: 2, amount: 3_050, incoming: false });
    const [dinner] = groups(entry(TODAY, 0, "food", { refunded: 100 }));
    expect(chipOf(dinner, byId, accounts)).toEqual({ title: "Jedzenie", count: 1, amount: 10_000, incoming: false });
    const [salary] = groups(entry(TODAY, 7_400, "pay", { description: "Wypłata" }));
    expect(chipOf(salary, byId, accounts)).toMatchObject({ amount: 740_000, incoming: true });
    expect(chipOf(refund, byId, accounts)).toMatchObject({ amount: 5_000, incoming: true });
  });

  it("transfer ma kierunek dopiero dla wybranego konta", () => {
    const row = transferRow(transfer(TODAY));
    const [main, card] = accounts;
    expect(chipOf(row, byId, accounts)).toMatchObject({ title: "Transfer", incoming: false });
    expect(chipOf(row, byId, accounts, main)).toMatchObject({ title: "→ Revolut", incoming: false });
    expect(chipOf(row, byId, accounts, card)).toMatchObject({ title: "← Konto główne", incoming: true });
    // Odłożenie na tym samym koncie niczego nie przesuwa.
    const goal = { id: "cel", name: "Wakacje", icon: null, is_piggy: false } as unknown as Transfer["goal"];
    const saved = transferRow(transfer(TODAY, { to_account_id: "Konto główne", goal }));
    expect(chipOf(saved, byId, accounts, main)).toMatchObject({ title: "→ Wakacje", incoming: false });
    const payout = transferRow(transfer(TODAY, { from_account_id: "Revolut", to_account_id: "Konto główne", goal, goal_out: true }));
    expect(chipOf(payout, byId, accounts, main)).toMatchObject({ title: "← Wakacje", incoming: true });
  });

  it("na telefonie kropka mówi, co to było, a skarbonka nie udaje wydatku", () => {
    const dot = (row: CalendarRow) => dotOf(row, TODAY, byId);
    const own = groups(entry(TODAY, 20, "food"), entry(TODAY, 7_400, "pay"), entry(TODAY, 50, "piggy"), entry(TODAY, 350, "broke"));
    expect(own.map(dot)).toEqual(["expense", "income", "moved", "moved"]);
    expect([refund, transferRow(transfer(TODAY))].map(dot)).toEqual(["moved", "moved"]);
    expect([...groups(entry("2026-12-24", 20, "food")), ...terms([rule("r")], term("r", "2026-12-24"))].map(dot)).toEqual(["planned", "planned"]);
  });

  it("przeciągnąć można wpis, ale nie opłatę za transfer, rozbicie skarbonki ani termin", () => {
    const movable = (row: CalendarRow) => canMove(row, byId);
    const own = groups(
      entry(TODAY, 20, "food"),
      entry(TODAY, 79, "bills", { recurring_rule_id: "r" }),
      entry(TODAY, 50, "piggy"),
      entry(TODAY, 5, "bills", { transfer_id: "t", description: "Opłata" }),
      entry(TODAY, 350, "broke")
    );
    expect(own.map(movable)).toEqual([true, true, true, false, false]);
    expect([refund, transferRow(transfer(TODAY)), ...terms([rule("r")], term("r", "2026-12-24"))].map(movable)).toEqual([false, false, false]);
  });

  it("przeniesiony wpis od razu stoi na nowym dniu, bez ruszania innych", () => {
    const rows = groups(entry(TODAY, 20, "food", { description: "Kawa" }), entry("2026-12-24", 90, "food", { description: "Obiad" }));
    const before = days(["2026-12-22", TODAY, "2026-12-24"], rows);
    const after = withMoved(before, rows[0], "2026-12-24");
    expect(after.map((day) => day.rows.map((row) => [chipOf(row, byId, accounts).title, row.date]))).toEqual([
      [],
      [],
      [["Obiad", "2026-12-24"], ["Kawa", "2026-12-24"]],
    ]);
    expect(before[1].rows).toHaveLength(1);
  });

  it("cofnięty wychodzi z połączonych, a takie same zostają na miejscu", () => {
    const [mine, other] = [entry(TODAY, 14, "food", { description: "Kawa" }), entry("2026-12-24", 16, "food", { description: "kawa" })];
    const [original] = groups(mine);
    // Po zapisie obie kawy stoją 24 grudnia w jednym wierszu.
    const saved = days([TODAY, "2026-12-24"], groups({ ...mine, date: "2026-12-24" }, other));
    const back = withMoved(saved, original, TODAY);
    expect(back.map((day) => day.rows.map((row) => chipOf(row, byId, accounts)))).toEqual([
      [{ title: "Kawa", count: 1, amount: 1_400, incoming: false }],
      [{ title: "kawa", count: 1, amount: 1_600, incoming: false }],
    ]);
  });
});

describe("zdanie pod tytułem", () => {
  const sum = (month: string, rows: CalendarRow[]) =>
    plannedPayments(days(monthGrid(month), rows), { month, today: TODAY, categoryById: byId });
  const rules = [rule("r"), rule("pensja", { category_id: "pay" })];

  it("liczy to, co jeszcze będzie w tym miesiącu, bez wpływów i sąsiednich dni", () => {
    const rows = [
      ...terms(rules, term("r", TODAY), term("r", "2026-12-28", 67), term("pensja", "2026-12-29", 7_400), term("r", "2027-01-01", 1_200)),
      ...groups(
        entry("2026-12-22", 500, "food"),
        entry("2026-12-27", 64.5, "food", { description: "Teatr" }),
        entry("2026-12-27", 64.5, "food", { description: "Teatr" }),
        entry("2026-12-30", 99, null)
      ),
      transferRow(transfer("2026-12-28")),
    ];
    expect(sum("2026-12", rows)).toEqual({ count: 4, total: 27_500 });
    expect(sum("2027-01", rows)).toEqual({ count: 1, total: 120_000 });
  });

  it("brzmi inaczej dla bieżącego, przyszłego i minionego miesiąca", () => {
    // Kwoty mają twarde spacje, żeby nie łamały się w środku.
    const say = (count: number, total: number, month: string) =>
      plannedSentence({ count, total }, month, TODAY)?.replaceAll("\u00a0", " ") ?? null;
    expect(say(3, 27_500, "2026-12")).toBe("Przed Tobą 3 płatności na 275 zł do końca miesiąca");
    expect(say(1, 7_950, "2026-12")).toBe("Przed Tobą 1 płatność na 79,50 zł do końca miesiąca");
    expect(say(0, 0, "2026-12")).toBe("Do końca miesiąca nic nie jest zaplanowane");
    expect(say(8, 173_200, "2027-01")).toBe("Zaplanowane: 8 płatności na 1 732 zł");
    expect(say(0, 0, "2027-01")).toBe("Na ten miesiąc nic nie jest zaplanowane");
    expect(say(0, 0, "2026-11")).toBeNull();
  });
});

describe("pierwszy dzień z aplikacją", () => {
  it("dziś i dalej jest saldo, wcześniej nie ma nic zmyślonego", () => {
    const newYear = "2027-01-01";
    const grid = calendarDays(monthGrid("2027-01"), [] satisfies EntryGroup[], {
      today: newYear,
      total: 500_000,
      changes: [],
      knownFrom: newYear,
    });
    expect(grid.slice(0, 6).map(({ balance }) => balance)).toEqual([null, null, null, null, 500_000, 500_000]);
    expect(grid.at(-1)?.balance).toBe(500_000);
  });
});
