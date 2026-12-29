import { describe, expect, it } from "vitest";

import {
  canShowSpan,
  categoryTrends,
  comparesFrom,
  expensesIn,
  firstFullMonth,
  firstRecorded,
  frequentPurchases,
  fullMonths,
  largestOf,
  monthScope,
  recordedBefore,
  spanDays,
  spanFromParams,
  spanHref,
  spanLabel,
  stepSpan,
  switchSpan,
  weekBars,
  weekLabel,
  yearMonths,
} from "@/lib/analytics";
import type { Category, Entry } from "@/lib/budget";

const TODAY = "2026-12-23";
const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "food2", name: "jedzenie ", type: "wydatek" },
  { id: "bills", name: "Rachunki", type: "wydatek" },
  { id: "fun", name: "Rozrywka", type: "wydatek" },
  { id: "pay", name: "Wynagrodzenie", type: "przychod" },
  { id: "piggy", name: "Skarbonka", type: "wydatek" },
];
const byId = new Map(categories.map((c) => [c.id, c]));

let counter = 0;
const entry = (
  date: string,
  amount: number,
  category_id: string | null = "food",
  patch: Partial<Entry> = {}
): Entry => ({
  id: `wpis-${++counter}`,
  amount,
  date,
  description: null,
  category_id,
  created_at: `${date}T12:00:00Z`,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
  ...patch,
});
const rule = { recurring_rule_id: "czynsz" };

const params = (text: string) => new URLSearchParams(text);

describe("okres w adresie", () => {
  it("czyta miesiąc i rok, a błędny albo przyszły zamienia na bieżący miesiąc", () => {
    expect(spanFromParams(params(""), TODAY)).toBe("2026-12");
    expect(spanFromParams(params("miesiac=2026-11"), TODAY)).toBe("2026-11");
    expect(spanFromParams(params("rok=2025"), TODAY)).toBe("2025");
    for (const wrong of ["miesiac=2026-13", "miesiac=2027-01", "rok=2027", "rok=1999", "rok=abcd"]) {
      expect(spanFromParams(params(wrong), TODAY)).toBe("2026-12");
    }
  });

  it("adres i odczyt są odwrotne, a bieżący miesiąc nie ma parametru", () => {
    expect(spanHref("2026-12", TODAY)).toBe("/analityka");
    for (const span of ["2026-12", "2026-01", "2024-05", "2026", "2025"]) {
      const [, search = ""] = spanHref(span, TODAY).split("?");
      expect(spanFromParams(params(search), TODAY)).toBe(span);
    }
  });

  it("strzałki przechodzą przez granicę roku i nie wchodzą w przyszłość", () => {
    expect(stepSpan("2027-01", -1)).toBe("2026-12");
    expect(stepSpan("2026", -1)).toBe("2025");
    expect(canShowSpan(stepSpan("2026-12", 1), TODAY)).toBe(false);
    expect(canShowSpan(stepSpan("2026", 1), TODAY)).toBe(false);
    expect(canShowSpan("2026-11", TODAY)).toBe(true);
    expect(canShowSpan("1999-12", TODAY)).toBe(false);
  });

  it("przełącznik wraca do bieżącego miesiąca albo do grudnia minionego roku", () => {
    expect(switchSpan("2025-04", true, TODAY)).toBe("2025");
    expect(switchSpan("2026", false, "2026-08-03")).toBe("2026-08");
    expect(switchSpan("2025", false, TODAY)).toBe("2025-12");
    expect(switchSpan("2025-04", false, TODAY)).toBe("2025-04");
  });

  it("podpis i dni okresu", () => {
    expect([spanLabel("2026-12"), spanLabel("2026")]).toEqual(["Grudzień 2026", "Rok 2026"]);
    expect(spanDays("2026-12", TODAY)).toEqual({ from: "2026-12-01", to: "2026-12-31", until: TODAY });
    expect(spanDays("2026-02", TODAY).until).toBe("2026-02-28");
    expect(spanDays("2026", TODAY)).toEqual({ from: "2026-01-01", to: "2026-12-31", until: TODAY });
    expect(spanDays("2025", TODAY).until).toBe("2025-12-31");
  });
});

describe("expensesIn", () => {
  it("bierze same wydatki z podanych dni, bez skarbonki i zwróconych w całości", () => {
    const rows = [
      entry("2026-12-01", 10),
      entry("2026-11-30", 11),
      entry("2026-12-24", 12),
      entry("2026-12-05", 0, "food", { refunded: 50 }),
      entry("2026-12-05", 13, "piggy"),
      entry("2026-12-05", 14, "pay"),
      entry("2026-12-05", 15, null),
    ];
    expect(expensesIn(rows, byId, "2026-12-01", TODAY).map(({ amount }) => amount)).toEqual([10]);
  });
});

describe("od kiedy aplikacja zna wydatki", () => {
  it("cofa się do pierwszej dłuższej przerwy", () => {
    const rows = [
      entry("2026-09-01", 1),
      entry("2026-11-25", 1),
      entry("2026-12-10", 1),
      entry("2026-12-20", 1),
    ];
    expect(recordedBefore(rows, TODAY)).toEqual({ since: "2026-11-25", last: "2026-12-20" });
  });

  it("nie liczy wpisów, które powstały same, ani tych z przyszłą datą", () => {
    const rows = [entry("2026-12-01", 1, "bills", rule), entry("2026-12-27", 1)];
    expect(recordedBefore(rows, TODAY)).toBeNull();
    expect(recordedBefore([...rows, entry("2026-12-20", 1)], TODAY)?.since).toBe("2026-12-20");
  });

  it("po trzech tygodniach bez wpisów nie wie nic", () => {
    expect(recordedBefore([entry("2026-12-02", 1)], TODAY)?.last).toBe("2026-12-02");
    expect(recordedBefore([entry("2026-12-01", 1)], TODAY)).toBeNull();
  });

  it("miesiąc jest cały, gdy zaczęto go w pierwszym tygodniu", () => {
    expect(firstFullMonth("2027-01-07")).toBe("2027-01");
    expect(firstFullMonth("2027-01-08")).toBe("2027-02");
    expect(firstFullMonth("2026-12-20")).toBe("2027-01");
  });

  it("kto zaczął 1 stycznia, porównuje od lutego, a kto 20 stycznia, od marca", () => {
    const since = (date: string) => comparesFrom({ since: date, last: date });
    expect(since("2027-01-01")).toBe("2027-02");
    expect(since("2027-01-20")).toBe("2027-03");
    expect(comparesFrom(null)).toBeNull();
  });
});

describe("monthScope", () => {
  const scope = (month: string, today: string, dates: string[]) =>
    monthScope(month, today, dates.map((date) => entry(date, 10)), categories);

  it("w pierwszym miesiącu czeka z porównaniem do następnego", () => {
    const first = ["2027-01-02", "2027-01-15", "2027-02-01", "2027-02-10"];
    expect(scope("2027-01", "2027-01-15", first)).toMatchObject({ compare: false, waitsFor: "2027-02" });
    expect(scope("2027-02", "2027-02-10", first)).toMatchObject({ compare: true, waitsFor: null });
  });

  it("dla minionego miesiąca bez historii niczego nie obiecuje", () => {
    const dates = ["2027-01-02", "2027-01-15", "2027-01-31", "2027-02-10"];
    expect(scope("2027-01", "2027-02-10", dates)).toMatchObject({ compare: false, waitsFor: null });
  });

  it("po przerwie nie porównuje z niepełnym miesiącem ani niczego nie obiecuje", () => {
    const dates = ["2027-01-03", "2027-01-05", "2027-02-20", "2027-03-02"];
    expect(scope("2027-03", "2027-03-02", dates)).toMatchObject({ compare: false, waitsFor: null });
  });

  it("bierze same wydatki z tego miesiąca", () => {
    const { expenses, entries } = scope("2027-02", "2027-02-10", ["2027-01-15", "2027-02-01", "2027-02-20"]);
    expect([entries.length, expenses.length]).toEqual([3, 1]);
  });
});

describe("categoryTrends", () => {
  const rows = [
    entry("2025-12-31", 999),
    entry("2026-01-15", 100),
    entry("2026-11-02", 40),
    entry("2026-11-23", 60),
    entry("2026-11-24", 500),
    entry("2026-12-02", 70),
    entry("2026-12-03", 30, "food2"),
    entry("2026-12-24", 800),
    entry("2026-11-10", 20, "fun"),
    entry("2026-08-10", 300, "bills"),
    entry("2026-12-10", 5000, "pay"),
  ];

  it("porównuje z tym samym dniem poprzedniego miesiąca i łączy duplikaty nazwy", () => {
    const { rows: trends, all } = categoryTrends(rows, byId, TODAY);
    expect(trends.map((t) => [t.category.name, t.total, t.before])).toEqual([
      ["Jedzenie", 100_00, 100_00],
      ["Rozrywka", 0, 20_00],
    ]);
    expect(trends[0].ids).toEqual(["food", "food2"]);
    expect([all.total, all.before]).toEqual([100_00, 120_00]);
  });

  it("trend ma 12 miesięcy, a suma obejmuje też kategorie, których nie ma na liście", () => {
    const { rows: trends, all } = categoryTrends(rows, byId, TODAY);
    expect(trends[0].months).toEqual([100_00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 600_00, 100_00]);
    expect(all.months[7]).toBe(300_00);
  });

  it("zamknięty miesiąc porównuje z całym poprzednim", () => {
    const { all } = categoryTrends(rows, byId, "2026-12-31");
    expect([all.total, all.before]).toEqual([900_00, 620_00]);
  });
});

describe("weekBars", () => {
  it("dzieli miesiąc po siedem dni i obok stawia poprzedni", () => {
    const rows = [
      entry("2026-12-01", 10),
      entry("2026-12-07", 5),
      entry("2026-12-08", 7),
      entry("2026-12-22", 9),
      entry("2026-12-26", 100),
      entry("2026-11-07", 3),
      entry("2026-11-29", 4),
    ];
    const bars = weekBars(rows, byId, "2026-12", TODAY);
    expect(bars.map(weekLabel)).toEqual(["1–7", "8–14", "15–21", "22–28", "29–31"]);
    expect(bars.map(({ total }) => total)).toEqual([15_00, 7_00, 0, 9_00, 0]);
    expect(bars.map(({ before }) => before)).toEqual([3_00, 0, 0, 0, 4_00]);
    expect(bars.map(({ phase }) => phase)).toEqual(["past", "past", "past", "now", "ahead"]);
  });

  it("w lutym nie ma piątego słupka, więc końcówka stycznia nie ma gdzie stanąć", () => {
    const rows = [entry("2027-01-30", 50), entry("2027-02-28", 8)];
    const bars = weekBars(rows, byId, "2027-02", "2027-03-10");
    expect(bars.map(weekLabel)).toEqual(["1–7", "8–14", "15–21", "22–28"]);
    expect(bars[3]).toMatchObject({ total: 8_00, before: 0, phase: "past" });
    expect(weekBars([], byId, "2028-02", "2028-03-10").map(weekLabel)[4]).toBe("29");
  });
});

describe("zakupy", () => {
  it("największe od największego, z równych późniejszy", () => {
    const rows = [entry("2026-12-01", 5), entry("2026-12-02", 9), entry("2026-12-03", 9)];
    expect(largestOf(rows, 2).map(({ date }) => date)).toEqual(["2026-12-03", "2026-12-02"]);
  });

  it("częste łączą się jak w Transakcjach, tylko w całym okresie", () => {
    const rows = [
      entry("2026-12-01", 14.5, "food", { description: "kawa" }),
      entry("2026-12-09", 14.5, "food2", { description: "Kawa " }),
      entry("2026-12-20", 16, "food", { description: "Kawa" }),
      entry("2026-12-02", 60, "food", { description: "Pizza" }),
      entry("2026-12-03", 60, "food", { description: "Pizza" }),
      ...["2026-12-01", "2026-12-08", "2026-12-15"].map((date) => entry(date, 100)),
      ...["2026-10-01", "2026-11-01", "2026-12-01"].map((date) =>
        entry(date, 1200, "bills", { description: "Czynsz", ...rule })
      ),
    ];
    const found = frequentPurchases(rows, byId, 5);
    expect(found.map((f) => [f.title, f.description, f.count, f.total])).toEqual([
      ["Jedzenie", "", 3, 300_00],
      ["Kawa", "Kawa", 3, 45_00],
    ]);
    expect(found[1].ids).toEqual(["food", "food2"]);
    expect(frequentPurchases(rows, byId, 1)).toHaveLength(1);
  });
});

describe("rok", () => {
  const rows = [
    entry("2026-09-20", 10),
    entry("2026-10-05", 100),
    entry("2026-12-01", 30),
    entry("2026-12-10", 7000, "pay"),
  ];
  const months = yearMonths(rows, byId, "2026", TODAY);

  it("pokazuje miesiące od pierwszego z wpisami do bieżącego", () => {
    expect(months).toHaveLength(12);
    expect(months.filter(({ known }) => known).map(({ month }) => month)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(months[11]).toMatchObject({ income: 7000_00, expenses: 30_00 });
    expect(yearMonths([], byId, "2026", TODAY).some(({ known }) => known)).toBe(false);
  });

  it("do średniej nie wchodzi miesiąc niepełny, bieżący ani bez wydatków", () => {
    expect(fullMonths(months, firstRecorded(rows), TODAY).map(({ month }) => month)).toEqual(["2026-10"]);
    expect(fullMonths(months, null, TODAY)).toEqual([]);
  });

  it("pierwszy wpis to ten ręczny, a nie zapisany przez stałą płatność", () => {
    expect(firstRecorded([entry("2026-09-20", 10), entry("2026-01-01", 1200, "bills", rule)])).toBe("2026-09-20");
    expect(firstRecorded([])).toBeNull();
  });
});
