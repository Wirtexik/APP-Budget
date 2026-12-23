import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import type { UpcomingOccurrence } from "@/lib/recurring";
import {
  describeLeft,
  describeTerm,
  groupRules,
  likelySame,
  nextLabel,
  ruleTitle,
  spendingOf,
  termLabel,
  yearAhead,
  yearlyTotal,
  type Rule,
} from "@/lib/recurring-plan";

const TODAY = "2026-12-23";

const category = (id: string, name: string, type: Category["type"] = "wydatek"): Category => ({ id, name, type });
const byId = new Map(
  [category("bills", "Rachunki"), category("pay", "Wynagrodzenie", "przychod"), category("piggy", "Skarbonka")].map((c) => [c.id, c])
);
const rule = (id: string, over: Partial<Rule> = {}): Rule => ({
  id,
  category_id: "bills",
  account_id: null,
  amount: 100,
  description: id,
  frequency: "monthly",
  interval_count: 1,
  start_date: "2026-01-10",
  end_date: null,
  max_occurrences: null,
  is_active: true,
  run_index: 0,
  occurrences_count: 0,
  next_run_date: "2027-01-10",
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});
const term = (rule_id: string, occurs_on: string, amount = 100): UpcomingOccurrence => ({
  rule_id,
  occurs_on,
  amount,
  category_id: "bills",
  description: null,
});
const months = (rule_id: string, amount: number, count = 12) =>
  Array.from({ length: count }, (_, i) => term(rule_id, `${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-10`, amount));

describe("groupRules", () => {
  const rules = [
    rule("Netflix", { amount: 67 }),
    rule("Czynsz", { amount: 1200 }),
    rule("Wypłata", { category_id: "pay", amount: 7400 }),
    rule("Do skarbonki", { category_id: "piggy" }),
    rule("HBO", { is_active: false }),
    rule("Rata", { max_occurrences: 12, occurrences_count: 12, next_run_date: null }),
  ];
  const occurrences = [...months("Netflix", 67), ...months("Czynsz", 1200), ...months("Wypłata", 7400), ...months("Do skarbonki", 100)];
  const groups = groupRules(rules, occurrences, byId, TODAY);
  const titles = (views: { title: string }[]) => views.map(({ title }) => title);

  it("dzieli na płatności od najdroższej, wpływy, odkładanie i to, co stoi", () => {
    expect(titles(groups.payments)).toEqual(["Czynsz", "Netflix"]);
    expect(titles(groups.income)).toEqual(["Wypłata"]);
    expect(titles(groups.saving)).toEqual(["Do skarbonki"]);
    expect(titles(groups.stopped)).toEqual(["HBO", "Rata"]);
  });

  it("koszt roczny to prawdziwe terminy, więc rata z czterema wpłatami liczy się cztery razy", () => {
    expect(groups.payments.map(({ yearly }) => yearly)).toEqual([1_440_000, 80_400]);
    expect(yearlyTotal(groups.payments)).toBe(1_520_400);
    const [loan] = groupRules([rule("Rata", { max_occurrences: 12 })], months("Rata", 163, 4), byId, TODAY).payments;
    expect(loan.yearly).toBe(65_200);
  });

  it("rok liczy się od jutra: dzisiejszy termin jest już wpisem, a trzynasty wypada za rok", () => {
    const days = ["2026-12-23", "2026-12-24", "2027-12-23", "2027-12-24"].map((day) => term("Czynsz", day, 10));
    expect(groupRules([rule("Czynsz")], days, byId, TODAY).payments[0].yearly).toBe(2_000);
    expect([yearAhead(TODAY), yearAhead("2028-02-29")]).toEqual(["2027-12-23", "2029-03-01"]);
  });
});

describe("opisy", () => {
  it("mówią, kiedy wypada termin", () => {
    const text = (over: Partial<Rule>) => describeTerm(rule("x", over));
    expect([
      text({}),
      text({ start_date: "2026-01-31" }),
      text({ interval_count: 3 }),
      text({ frequency: "weekly", interval_count: 2, start_date: "2026-12-25" }),
      text({ frequency: "weekly", start_date: "2026-12-22" }),
      text({ frequency: "yearly", start_date: "2026-03-14" }),
      text({ frequency: "daily" }),
    ]).toEqual([
      "Co miesiąc, 10. dnia",
      "Co miesiąc, ostatniego dnia",
      "Co kwartał, 10. dnia",
      "Co 2 tygodnie, w piątek",
      "Co tydzień, we wtorek",
      "Co rok, 14 marca",
      "Codziennie",
    ]);
  });

  it("mówią, ile jeszcze zostało", () => {
    const left = (over: Partial<Rule>) => describeLeft(rule("x", over));
    expect([left({}), left({ end_date: "2027-12-31" }), left({ max_occurrences: 12, occurrences_count: 8 }), left({ max_occurrences: 1 }), left({ max_occurrences: 3, occurrences_count: 3 })]).toEqual([
      null,
      "do 31.12.2027",
      "jeszcze 4 razy",
      "jeszcze 1 raz",
      null,
    ]);
  });

  it("następny termin: słowem, a z rokiem dopiero za ponad 12 miesięcy", () => {
    expect(["2026-12-22", TODAY, "2026-12-24", "2027-01-01", "2028-03-14"].map((day) => termLabel(day, TODAY))).toEqual([
      "dziś",
      "dziś",
      "jutro",
      "1 stycznia",
      "14 marca 2028",
    ]);
    expect([nextLabel({ rule: rule("x"), status: "paused" }, TODAY), nextLabel({ rule: rule("x", { next_run_date: null }), status: "finished" }, TODAY)]).toEqual(["wstrzymane", "zakończone"]);
  });

  it("tytuł to opis, a bez niego kategoria", () => {
    expect([ruleTitle(" Prąd ", byId.get("bills")), ruleTitle("  ", byId.get("bills")), ruleTitle(null, undefined)]).toEqual(["Prąd", "Rachunki", "Bez opisu"]);
  });
});

describe("likelySame", () => {
  const last = { date: "2026-12-20" };
  const same = (term: string, date: string) => likelySame(last, term, date) !== null;

  it("tuż po terminie chodzi pewnie o wpis, który już jest", () => {
    expect([same("2027-01-20", "2026-12-21"), same("2027-01-20", "2026-12-27"), same("2027-01-20", "2026-12-19")]).toEqual([true, true, true]);
  });

  it("bliżej następnego terminu, w jego dniu, po nim i bez wcześniejszych wpisów nie pyta", () => {
    expect([same("2027-01-20", "2027-01-15"), same("2027-01-20", "2027-01-20"), same("2027-01-20", "2027-01-27"), likelySame(undefined, "2027-01-20", "2026-12-21") !== null]).toEqual([false, false, false, false]);
    // W połowie drogi rozstrzyga najbliższy termin, bo to jego dotyczy przycisk.
    expect(same("2026-12-30", "2026-12-25")).toBe(false);
  });
});

describe("spendingOf", () => {
  it("sumuje same płatności, bez wpływów i odkładania", () => {
    const payment = (id: string, amount: number) => ({ key: id, date: TODAY, title: id, category: byId.get(id)!, amount });
    expect(spendingOf([payment("bills", -7_900), payment("bills", -100), payment("pay", 740_000), payment("piggy", -5_000)])).toBe(8_000);
  });
});
