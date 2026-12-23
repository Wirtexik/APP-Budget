import { describe, expect, it } from "vitest";

import type { ReportRow } from "@/lib/analytics";
import type { Category } from "@/lib/budget";
import { busiestWeekdays, dayMap, dayTotals, daysOfYear } from "@/lib/day-map";

const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "pay", name: "Wynagrodzenie", type: "przychod" },
];
const byId = new Map(categories.map((c) => [c.id, c]));

const row = (date: string, amount: number, patch: Partial<ReportRow> = {}): ReportRow => ({
  date,
  amount,
  category_id: "food",
  recurring_rule_id: null,
  ...patch,
});

describe("dayTotals", () => {
  const rows = [
    row("2026-12-20", 5),
    row("2027-01-02", 10),
    row("2027-01-02", 4.5),
    row("2027-01-05", 1200, { recurring_rule_id: "czynsz" }),
    row("2027-01-06", 7000, { category_id: "pay" }),
    row("2027-01-20", 9),
  ];
  const totals = dayTotals(rows, byId, "2027", "2027-01-08");

  it("sumuje dni bez stałych płatności, a przyszłe zostawia puste", () => {
    expect(totals).toHaveLength(365);
    expect(totals.slice(0, 9)).toEqual([0, 14_50, 0, 0, 0, 0, 0, 0, null]);
  });

  it("dni sprzed pierwszego wpisu są nieznane, a nie bez wydatków", () => {
    const late = dayTotals([row("2026-09-20", 5)], byId, "2026", "2026-09-21");
    expect(late.filter((total) => total !== null)).toEqual([5_00, 0]);
    expect(dayTotals([], byId, "2026", "2026-09-21").every((total) => total === null)).toBe(true);
  });
});

describe("dayMap", () => {
  it("tydzień to kolumna od poniedziałku, a rok mieści się w całości", () => {
    const { days, weeks } = dayMap("2027", []);
    expect(days).toHaveLength(365);
    // 1 stycznia 2027 to piątek.
    expect(days[0]).toMatchObject({ date: "2027-01-01", week: 0, weekday: 4 });
    expect(days[3]).toMatchObject({ date: "2027-01-04", week: 1, weekday: 0 });
    expect(weeks).toBe(53);
    expect(daysOfYear("2028")).toHaveLength(366);
  });

  it("nazwa miesiąca stoi nad jego pierwszą pełną kolumną", () => {
    const { months } = dayMap("2027", []);
    expect(months).toHaveLength(12);
    // Styczeń od początku, luty i marzec zaczynają się w poniedziałek.
    expect(months.slice(0, 4)).toEqual([0, 5, 9, 14]);
  });

  it("odcień zależy od tego, ile zwykle wydaje się na dzień", () => {
    const totals = Array.from({ length: 100 }, (_, i) => (i + 1) * 100);
    const { days } = dayMap("2027", [0, null, ...totals]);
    expect([days[0].shade, days[1].shade]).toEqual([0, 0]);
    const shades = days.slice(2, 102).map(({ shade }) => shade);
    expect([1, 2, 3, 4, 5].map((shade) => shades.filter((s) => s === shade).length)).toEqual([51, 25, 15, 7, 2]);
  });
});

describe("busiestWeekdays", () => {
  /** Kwota dla dnia tygodnia, od poniedziałku. */
  const year = (amounts: number[], known = 200) =>
    dayMap("2027", dayMap("2027", []).days.map(({ weekday }, i) => (i < known ? amounts[weekday] : null)));

  it("mówi, w które dni wydaje się najwięcej", () => {
    expect(busiestWeekdays(year([0, 10, 10, 10, 10, 90, 80]))).toBe("w soboty i niedziele");
    expect(busiestWeekdays(year([10, 90, 10, 10, 10, 10, 10]))).toBe("we wtorki");
  });

  it("milczy, gdy dni są podobne albo jest ich za mało", () => {
    expect(busiestWeekdays(year([10, 10, 10, 10, 10, 10, 10]))).toBeNull();
    expect(busiestWeekdays(year([0, 0, 0, 0, 0, 90, 80], 40))).toBeNull();
    expect(busiestWeekdays(year([0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });

  it("jeden ogromny zakup nie robi z wtorku najdroższego dnia", () => {
    const { days } = dayMap("2027", []);
    const totals = days.map(({ weekday, date }, i) =>
      i >= 200 ? null : date === "2027-03-02" ? 900_000 : [20, 20, 20, 20, 20, 60, 20][weekday]
    );
    expect(busiestWeekdays(dayMap("2027", totals))).toBe("w soboty");
  });
});
