import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import {
  MONTHS,
  axisTicks,
  changePercent,
  comparisonDay,
  expenseSlices,
  expensesByCategory,
  flowStart,
  flowUntil,
  monthEnds,
  monthFlows,
  monthGenitive,
  monthOutlook,
  pastDayLabel,
  paymentHorizon,
  paymentsThisMonth,
  untilLabel,
  upcomingPayments,
  weekOf,
  type FlowRow,
  type Payment,
} from "@/lib/dashboard";

const TODAY = "2026-12-23";
const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "food2", name: "jedzenie ", type: "wydatek" },
  { id: "bills", name: "Rachunki", type: "wydatek" },
  { id: "pay", name: "Wynagrodzenie", type: "przychod" },
  { id: "piggy", name: "Skarbonka", type: "wydatek" },
  { id: "broke", name: "Ze skarbonki", type: "przychod" },
];
const byId = new Map(categories.map((c) => [c.id, c]));

const row = (date: string, amount: number, category_id: string | null): FlowRow => ({
  date,
  amount,
  category_id,
});

const payment = (date: string, amount: number): Payment => ({
  key: `${date}:${amount}`,
  date,
  title: "Płatność",
  category: categories[2],
  amount,
});

describe("zakresy dat", () => {
  it("obejmują 12 miesięcy z bieżącym, także przez granicę roku", () => {
    expect(flowStart(TODAY)).toBe("2026-01-01");
    expect(flowStart("2027-02-28")).toBe("2026-03-01");
  });

  it("końce miesięcy uwzględniają ich długość, a bieżący kończy się dziś", () => {
    expect(monthEnds("2027-03-05", 4)).toEqual(["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-05"]);
  });

  it("horyzont płatności zawsze sięga końca miesiąca i tygodnia", () => {
    for (const today of ["2026-12-01", "2027-01-31", "2027-02-01", TODAY]) {
      const end = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
      expect(paymentHorizon(today) >= `${today.slice(0, 7)}-${end}`).toBe(true);
      expect(paymentHorizon(today) >= weekOf(today)[6]).toBe(true);
    }
  });

  it("tydzień zaczyna się w poniedziałek, także gdy dziś jest niedziela", () => {
    expect(weekOf(TODAY)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(weekOf("2026-12-27")[0]).toBe("2026-12-21");
    expect(weekOf("2026-12-28")[0]).toBe("2026-12-28");
  });

  it("nazywa odległość w dniach, także przez zmianę czasu", () => {
    const label = (date: string) => untilLabel(date, "2026-03-28");
    expect(["2026-03-28", "2026-03-29", "2026-03-30"].map(label)).toEqual([
      "dziś",
      "jutro",
      "za 2 dni",
    ]);
  });
});

describe("nazwy dni i miesięcy", () => {
  it("ostatnie dni nazywa słowem, dalsze datą, a rok dodaje tylko z innego roku", () => {
    const label = (date: string) => pastDayLabel(date, "2027-01-01");
    expect(["2027-01-01", "2026-12-31", "2026-12-30"].map(label)).toEqual([
      "dziś",
      "wczoraj",
      "30 grudnia 2026",
    ]);
    expect(pastDayLabel("2026-12-21", TODAY)).toBe("21 grudnia");
  });

  it("odmienia miesiąc", () => {
    expect(["2026-12-23", "2027-02-01"].map(monthGenitive)).toEqual(["grudnia", "lutego"]);
  });
});

describe("sumy miesięcy", () => {
  const rows = [
    row("2026-11-05", 100, "food"),
    row("2026-12-01", 7400, "pay"),
    row("2026-12-23", 0.1, "food"),
    row("2026-12-23", 0.2, "food"),
    row("2026-12-24", 999, "food"),
    row("2026-12-02", 50, null),
    row("2025-12-02", 50, "food"),
  ];

  it("mają wszystkie miesiące po kolei; bez wpisów z przyszłości i bez kategorii", () => {
    const flows = monthFlows(rows, byId, TODAY);
    expect(flows).toHaveLength(MONTHS);
    expect([flows[0].month, flows[11].month]).toEqual(["2026-01", "2026-12"]);
    expect(flows[10]).toEqual({ month: "2026-11", income: 0, expenses: 10_000 });
    expect(flows[11]).toEqual({ month: "2026-12", income: 740_000, expenses: 30 });
  });

  it("skarbonka nie jest wydatkiem ani przychodem", () => {
    const saving = [row("2026-12-05", 50, "piggy"), row("2026-12-06", 300, "broke"), row("2026-12-07", 10, "food")];
    expect(flowUntil(saving, byId, TODAY)).toEqual({ income: 0, expenses: 1_000 });
    expect(expensesByCategory(saving, byId, TODAY).map(({ category }) => category.id)).toEqual(["food"]);
  });

  it("liczą od początku miesiąca do podanego dnia włącznie", () => {
    expect(flowUntil(rows, byId, "2026-11-04")).toEqual({ income: 0, expenses: 0 });
    expect(flowUntil(rows, byId, "2026-11-05")).toEqual({ income: 0, expenses: 10_000 });
    const year = [row("2025-12-31", 1, "food"), row("2026-01-01", 2, "food"), row("2026-12-23", 3, "food")];
    expect(flowUntil(year, byId, TODAY, "2026-01-01").expenses).toBe(500);
    expect(expensesByCategory(year, byId, TODAY, "2026-01-01")[0].total).toBe(500);
  });
});

describe("porównanie z poprzednim miesiącem", () => {
  it("bierze ten sam dzień, a w krótszym miesiącu ostatni", () => {
    expect(comparisonDay(TODAY)).toBe("2026-11-23");
    expect(comparisonDay("2027-01-05")).toBe("2026-12-05");
    expect(comparisonDay("2027-03-30")).toBe("2027-02-28");
  });

  it("ostatniego dnia porównuje całe miesiące", () => {
    expect(comparisonDay("2027-02-28")).toBe("2027-01-31");
    expect(comparisonDay("2027-04-30")).toBe("2027-03-31");
  });

  it("liczy procent, a bez poprzedniej kwoty nie zgaduje", () => {
    expect([changePercent(110, 100), changePercent(94, 100), changePercent(5, 0)]).toEqual([
      10,
      -6,
      null,
    ]);
  });
});

describe("wydatki wg kategorii", () => {
  it("łączą stare duplikaty nazwy i idą od największych", () => {
    const totals = expensesByCategory(
      [
        row("2026-12-03", 10, "food"),
        row("2026-12-04", 15, "food2"),
        row("2026-12-05", 100, "bills"),
        row("2026-12-05", 7400, "pay"),
        row("2026-11-30", 500, "food"),
        row("2026-12-24", 500, "food"),
      ],
      byId,
      TODAY
    );
    expect(totals.map(({ category, ids, total }) => [category.name, ids, total])).toEqual([
      ["Rachunki", ["bills"], 10_000],
      ["Jedzenie", ["food", "food2"], 2_500],
    ]);
  });

  it("nie pokazują kategorii, w której wszystko wróciło", () => {
    // Suma 0 na wykresie to dzielenie przez zero.
    expect(expensesByCategory([row("2026-12-03", 0, "food")], byId, TODAY)).toEqual([]);
  });

  it("nadmiar najmniejszych składają w „Pozostałe”", () => {
    const totals = [9, 8, 7, 6].map((total) => ({
      category: { id: `c${total}`, name: `K${total}`, type: "wydatek" as const },
      ids: [`c${total}`],
      total,
    }));
    expect(expenseSlices(totals, 4).map((s) => s.label)).toEqual(["K9", "K8", "K7", "K6"]);
    expect(expenseSlices(totals, 3).map((s) => [s.label, s.total, s.ids])).toEqual([
      ["K9", 9, ["c9"]],
      ["K8", 8, ["c8"]],
      ["Pozostałe (2)", 13, ["c7", "c6"]],
    ]);
  });
});

describe("płatności przed nami", () => {
  const occurrence = (occurs_on: string, amount: number, category_id: string, description: string | null) => ({
    rule_id: "r1",
    occurs_on,
    amount,
    category_id,
    description,
  });

  it("łączą zlecenia i wpisy z przyszłą datą, od najbliższych, ze znakiem", () => {
    const list = upcomingPayments(
      [
        occurrence("2026-12-28", 67, "bills", " Netflix "),
        occurrence("2026-12-22", 1, "bills", "zaległe"),
        occurrence("2026-12-23", 5, "bills", null),
        occurrence("2027-01-10", 7400, "pay", null),
      ],
      [
        { ...row("2026-12-24", 79, "bills"), id: "t1", description: "Internet" },
        { ...row("2026-12-25", 79, null), id: "t2", description: "bez kategorii" },
      ],
      byId,
      TODAY
    );
    expect(list.map(({ date, title, amount }) => [date, title, amount])).toEqual([
      ["2026-12-23", "Rachunki", -500],
      ["2026-12-24", "Internet", -7_900],
      ["2026-12-28", "Netflix", -6_700],
      ["2027-01-10", "Wynagrodzenie", 740_000],
    ]);
    expect(new Set(list.map(({ key }) => key)).size).toBe(4);
  });

  it("w miesiącu liczą się tylko wydatki do jego końca", () => {
    const list = [
      payment("2026-12-24", -100),
      payment("2026-12-28", 500),
      payment("2026-12-31", -100),
      payment("2027-01-01", -100),
    ];
    expect(paymentsThisMonth(list, TODAY)).toHaveLength(2);
  });
});

describe("monthOutlook", () => {
  it("odejmuje zaplanowane płatności i dzieli resztę na dni", () => {
    const outlook = monthOutlook(
      { income: 820_000, expenses: 469_600 },
      [payment("2026-12-24", -7_900), payment("2026-12-28", 10_000), payment("2027-01-02", -99_900)],
      TODAY
    );
    expect(outlook).toMatchObject({
      state: "onTrack",
      left: 350_400,
      incoming: 10_000,
      outgoing: 7_900,
      balance: 352_500,
      remaining: 352_500,
      byLimits: false,
      daysLeft: 8,
      perDay: 44_000,
      usedPercent: 57,
    });
  });

  it("rozróżnia pusty miesiąc, brak przychodów, brak na płatności i minus", () => {
    const state = (income: number, expenses: number, ...payments: Payment[]) =>
      monthOutlook({ income, expenses }, payments, TODAY).state;
    expect(state(0, 0)).toBe("empty");
    expect(state(0, 100)).toBe("noIncome");
    expect(state(0, 0, payment("2026-12-24", -100))).toBe("noIncome");
    expect(state(100, 50, payment("2026-12-24", -100))).toBe("short");
    expect(state(100, 150)).toBe("over");
    // Wypłata jeszcze przed nami pokrywa dzisiejszy minus.
    expect(state(100, 150, payment("2026-12-28", 100))).toBe("onTrack");
    expect(state(100, 100)).toBe("onTrack");
  });

  it("ostatniego dnia miesiąca nie dzieli przez zero", () => {
    const outlook = monthOutlook({ income: 100_000, expenses: 0 }, [], "2026-12-31");
    expect([outlook.daysLeft, outlook.perDay, outlook.remaining]).toEqual([0, null, 100_000]);
  });

  it("bez przychodów nie podaje procentu ani kwoty na dzień", () => {
    const outlook = monthOutlook({ income: 0, expenses: 5_000 }, [], TODAY);
    expect([outlook.usedPercent, outlook.perDay]).toEqual([null, null]);
  });
});

describe("monthOutlook z limitami", () => {
  const spending = (limit: number, used: number, planned = 0) => ({ limit, used, planned });
  const outlook = (
    flow: { income: number; expenses: number },
    plan: { spending: ReturnType<typeof spending> | null; toSave?: number; saved?: number },
    ...payments: Payment[]
  ) => monthOutlook(flow, payments, TODAY, { toSave: 0, saved: 0, ...plan });

  it("kwota na dzień wynika z limitów po zaplanowanych w nich płatnościach", () => {
    expect(
      outlook(
        { income: 820_000, expenses: 469_600 },
        { spending: spending(545_000, 469_600, 27_500) },
        payment("2026-12-24", -27_500)
      )
    ).toMatchObject({ state: "onTrack", byLimits: true, remaining: 47_900, balance: 322_900, perDay: 5_900 });
  });

  it("limit nie obiecuje pieniędzy, których nie ma", () => {
    expect(
      outlook({ income: 100_000, expenses: 60_000 }, { spending: spending(200_000, 60_000) })
    ).toMatchObject({ state: "onTrack", byLimits: false, remaining: 40_000, perDay: 5_000 });
  });

  it("niewpłacona część planu odkładania nie jest do wydania", () => {
    const flow = { income: 500_000, expenses: 300_000 };
    expect(outlook(flow, { spending: null, toSave: 60_000 })).toMatchObject({ state: "onTrack", remaining: 140_000 });
    expect(outlook(flow, { spending: spending(480_000, 300_000), toSave: 60_000 })).toMatchObject({
      byLimits: false,
      remaining: 140_000,
    });
    expect(outlook(flow, { spending: null, toSave: 230_000 }).state).toBe("savingShort");
  });

  it("odłożone zmniejsza to, co zostaje z przychodów, a wypłata z celu to powiększa", () => {
    const flow = { income: 500_000, expenses: 300_000 };
    expect(outlook(flow, { spending: null, saved: 50_000 })).toMatchObject({ left: 150_000, remaining: 150_000 });
    expect(outlook(flow, { spending: null, saved: -50_000 })).toMatchObject({ left: 250_000 });
    // Limity mówią, ile wolno wydać; odkładanie ich nie zmniejsza.
    expect(outlook(flow, { spending: spending(310_000, 300_000), saved: 50_000 })).toMatchObject({
      byLimits: true,
      remaining: 10_000,
    });
  });

  it("zakup za pieniądze z celu nie psuje miesiąca", () => {
    expect(outlook({ income: 500_000, expenses: 900_000 }, { spending: null, saved: -600_000 })).toMatchObject({
      state: "onTrack",
      remaining: 200_000,
    });
  });

  it("bez przychodów liczą się same limity, także zanim cokolwiek zapisano", () => {
    expect(outlook({ income: 0, expenses: 0 }, { spending: spending(80_000, 0), toSave: 60_000 })).toMatchObject({
      state: "onTrack",
      byLimits: true,
      remaining: 80_000,
      perDay: 10_000,
    });
    // Sam plan odkładania to nie limit wydatków.
    expect(outlook({ income: 0, expenses: 0 }, { spending: null, toSave: 60_000 }).state).toBe("empty");
  });

  it("najpierw ostrzega o braku pieniędzy, potem o limitach, na końcu o odkładaniu", () => {
    const over = { spending: spending(10_000, 20_000), toSave: 90_000 };
    expect(outlook({ income: 10_000, expenses: 20_000 }, over).state).toBe("over");
    expect(outlook({ income: 25_000, expenses: 20_000 }, over, payment("2026-12-24", -9_000)).state).toBe("short");
    expect(outlook({ income: 50_000, expenses: 20_000 }, over).state).toBe("overLimits");
    expect(outlook({ income: 50_000, expenses: 20_000 }, { ...over, spending: spending(20_000, 20_000) }).state).toBe("savingShort");
    expect(outlook({ income: 0, expenses: 20_000 }, over).state).toBe("overLimits");
  });

  it("wykorzystany co do grosza limit nie jest przekroczony", () => {
    const flow = { income: 900_000, expenses: 20_000 };
    expect(outlook(flow, { spending: spending(20_000, 20_000) })).toMatchObject({ state: "onTrack", perDay: null });
    expect(outlook(flow, { spending: spending(20_000, 15_000, 5_001) }).state).toBe("overLimits");
  });
});

describe("axisTicks", () => {
  it("daje trzy okrągłe kroki, które mieszczą największą kwotę", () => {
    expect(axisTicks(820_000)).toEqual([300_000, 600_000, 900_000]);
    expect(axisTicks(450_000)).toEqual([150_000, 300_000, 450_000]);
    expect(axisTicks(1_234_500_00)).toEqual([500_000_00, 1_000_000_00, 1_500_000_00]);
  });

  it("nigdy nie schodzi poniżej pełnych złotych ani poniżej kwoty", () => {
    for (const max of [0, 1, 350, 449, 1_000, 3_333, 99_999, 100_001, 9_999_999_999]) {
      const ticks = axisTicks(max);
      expect(ticks[2]).toBeGreaterThanOrEqual(max);
      expect(ticks.every((tick) => tick % 100 === 0)).toBe(true);
    }
  });
});
