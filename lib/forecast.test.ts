import { describe, expect, it } from "vitest";

import type { Recorded, ReportRow } from "@/lib/analytics";
import { shiftDay, type Category } from "@/lib/budget";
import type { CalendarDay } from "@/lib/calendar";
import { dailySpending, limitsOverrun, monthForecast, roughly } from "@/lib/forecast";
import type { LimitStatus } from "@/lib/limits";

const TODAY = "2026-12-23";
const bought = (date: string, amount: number, recurring_rule_id: string | null = null): ReportRow => ({
  date,
  amount,
  category_id: "food",
  recurring_rule_id,
});
/** Zapiski z tylu ostatnich dni. */
const recorded = (days: number, last = TODAY): Recorded => ({ since: shiftDay(last, 1 - days), last });
/** Co dzień po 10 zł, a raz w tygodniu zakupy za 140 zł: razem 30 zł dziennie. */
const habits = (days: number, last = TODAY) =>
  Array.from({ length: days }, (_, i) => [
    bought(shiftDay(last, -i), 10),
    ...(i % 7 === 3 ? [bought(shiftDay(last, -i), 140)] : []),
  ]).flat();

describe("dailySpending", () => {
  it("po trzech tygodniach liczy typowy tydzień", () => {
    expect(dailySpending(habits(28), recorded(28))).toEqual({ perDay: 30_00, early: false });
    expect(dailySpending(habits(120), recorded(120))).toEqual({ perDay: 30_00, early: false });
  });

  it("wcześniej średnią z dni i mówi, że to jeszcze niedokładne", () => {
    expect(dailySpending(habits(14), recorded(14))).toEqual({ perDay: 30_00, early: true });
  });

  it("jeden droższy tydzień nic nie zmienia", () => {
    const rows = [...habits(35), bought("2026-12-05", 900), bought("2026-12-06", 700)];
    expect(dailySpending(rows, recorded(35))?.perDay).toBe(30_00);
  });

  it("w pierwszych tygodniach pomija lodówkę, a nawet lodówkę i laptop", () => {
    const fridge = bought("2026-12-15", 2500);
    const laptop = bought("2026-12-18", 3500);
    expect(dailySpending([...habits(14), fridge], recorded(14))?.perDay).toBe(30_00);
    expect(dailySpending([...habits(14), fridge, laptop], recorded(14))?.perDay).toBe(30_00);
    expect(dailySpending([...habits(21), fridge, laptop], recorded(21))?.perDay).toBe(30_00);
  });

  it("dużych zakupów raz w tygodniu nie uznaje za jednorazowe", () => {
    const rows = [...habits(14), bought("2026-12-13", 450), bought("2026-12-20", 520)];
    expect(dailySpending(rows, recorded(14))?.perDay).toBe(99_00);
  });

  it("liczy do dnia ostatniego wpisu, więc uzupełnianie raz w tygodniu niczego nie zaniża", () => {
    const last = "2026-12-18";
    expect(dailySpending(habits(28, last), recorded(28, last))?.perDay).toBe(30_00);
    expect(dailySpending(habits(10, last), recorded(10, last))?.perDay).toBe(24_00);
  });

  it("nie liczy stałych płatności", () => {
    const rows = [...habits(28), bought("2026-12-01", 1200, "czynsz"), bought("2026-12-22", 79, "internet")];
    expect(dailySpending(rows, recorded(28))?.perDay).toBe(30_00);
  });

  it("nie zgaduje z kilku dni ani z kilku zakupów", () => {
    expect(dailySpending(habits(6), recorded(6))).toBeNull();
    expect(dailySpending(habits(10).slice(0, 4), recorded(10))).toBeNull();
    expect(dailySpending(habits(28), null)).toBeNull();
  });
});

describe("monthForecast", () => {
  const month = Array.from({ length: 31 }, (_, i) => shiftDay("2026-12-01", i));
  const days: CalendarDay[] = month.map((date) => ({
    date,
    rows: [],
    // 24. schodzi 79 zł, 28. wpływa 500 zł; pierwsze dwa dni nieznane.
    balance:
      date < "2026-12-03" ? null : 1000_00 - (date >= "2026-12-24" ? 79_00 : 0) + (date >= "2026-12-28" ? 500_00 : 0),
  }));
  const ahead = [
    { date: "2026-12-24", amount: -79_00 },
    { date: "2026-12-28", amount: 500_00 },
    { date: "2027-01-01", amount: -1200_00 },
  ];

  it("od salda z Kalendarza odejmuje zwykłe wydatki od jutra", () => {
    const forecast = monthForecast(days, ahead, { perDay: 50_00, early: false }, TODAY);
    expect(forecast).toMatchObject({
      today: 1000_00,
      incoming: 500_00,
      outgoing: 79_00,
      daysLeft: 8,
      usual: 400_00,
      end: 1021_00,
    });
    expect(forecast.today + forecast.incoming - forecast.outgoing - forecast.usual).toBe(forecast.end);
  });

  it("do dziś zostają prawdziwe salda, a nieznane dni są puste", () => {
    const { points } = monthForecast(days, ahead, { perDay: 50_00, early: false }, TODAY);
    expect(points.slice(0, 3).map(({ amount }) => amount)).toEqual([null, null, 1000_00]);
    expect(points[22]).toEqual({ date: TODAY, amount: 1000_00 });
    expect(points[23].amount).toBe(1000_00 - 79_00 - 50_00);
  });

  it("bez zwykłych wydatków zgadza się z Kalendarzem", () => {
    const { end, usual } = monthForecast(days, ahead, null, TODAY);
    expect([end, usual]).toEqual([days[30].balance, 0]);
  });
});

describe("limitsOverrun", () => {
  const food: Category = { id: "food", name: "Jedzenie", type: "wydatek" };
  const fun: Category = { id: "fun", name: "Rozrywka", type: "wydatek" };
  const byId = new Map([food, fun].map((c) => [c.id, c]));
  const limit = (used: number): LimitStatus => ({
    category: food,
    limit: 1000_00,
    used,
    planned: 100_00,
    saving: false,
  });

  it("dolicza zaplanowane i zwykłe wydatki do końca miesiąca", () => {
    const over = (used: number, daysLeft: number) =>
      limitsOverrun([limit(used)], habits(28), byId, recorded(28), daysLeft);
    expect(over(700_00, 8)).toBe(40_00);
    expect(over(700_00, 6)).toBe(0);
    expect(over(1100_00, 0)).toBe(200_00);
    expect(limitsOverrun([], habits(28), byId, recorded(28), 8)).toBe(0);
  });

  it("nie liczy wydatków z kategorii bez limitu", () => {
    const elsewhere = habits(28).map((row) => ({ ...row, category_id: "fun" }));
    expect(limitsOverrun([limit(700_00)], elsewhere, byId, recorded(28), 8)).toBe(0);
  });
});

it("roughly zaokrągla do dziesiątek złotych", () => {
  expect([23_274_56, -315_00, 4_99].map(roughly)).toEqual([23_270_00, -310_00, 0]);
});
