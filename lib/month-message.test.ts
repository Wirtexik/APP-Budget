import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import { monthOutlook, type Payment } from "@/lib/dashboard";
import { daysLeftLabel, monthMessage } from "@/lib/month-message";

const bills: Category = { id: "bills", name: "Rachunki", type: "wydatek" };

const message = (
  income: number,
  expenses: number,
  planned: [date: string, amount: number][] = [],
  today = "2026-12-23"
) => {
  const payments = planned.map(([date, amount]): Payment => ({
    key: date,
    date,
    title: "Płatność",
    category: bills,
    amount,
  }));
  const { title, text } = monthMessage(
    monthOutlook({ income, expenses }, payments, today),
    "Grudzień"
  );
  // Twarde spacje z kwot.
  return [title.join(" ").trim(), text].map((part) => part.replace(/\s/g, " "));
};

describe("monthMessage", () => {
  it("mówi, ile zostaje po płatnościach i ile to na dzień", () => {
    expect(message(820_000, 469_600, [["2026-12-24", -27_500]])).toEqual([
      "Grudzień idzie zgodnie z planem",
      "Po zaplanowanych płatnościach zostaje 3 229 zł, czyli około 403 zł dziennie do końca miesiąca.",
    ]);
  });

  it("bez planów i ostatniego dnia zdanie jest krótsze", () => {
    expect(message(100_000, 20_000)[1]).toBe(
      "Do końca miesiąca zostaje 800 zł, czyli około 100 zł dziennie."
    );
    expect(message(100_000, 20_000, [], "2026-12-31")[1]).toBe("Na koniec miesiąca zostaje 800 zł.");
    expect(message(100_000, 20_000, [["2026-12-31", -10_000]], "2026-12-31")[1]).toBe(
      "Po zaplanowanych płatnościach zostaje 700 zł."
    );
  });

  it("wspomina zaplanowane wpływy", () => {
    expect(
      message(0, 20_000, [
        ["2026-12-28", 500_000],
        ["2026-12-29", -10_000],
      ])[1]
    ).toContain("Po zaplanowanych wpływach i płatnościach zostaje 4 700 zł");
  });

  it("ostrzega, zanim zabraknie na płatności", () => {
    expect(message(100_000, 80_000, [["2026-12-24", -50_000]])).toEqual([
      "Na płatności zabraknie 300 zł",
      "Na dziś zostaje 200 zł, a do końca miesiąca zaplanowane są płatności na 500 zł.",
    ]);
  });

  it("nazywa minus po imieniu", () => {
    expect(message(100_000, 130_000, [["2026-12-24", -5_000]])).toEqual([
      "Grudzień jest na minusie",
      "Wydatki są o 300 zł większe niż przychody. Przed Tobą jeszcze płatności na 50 zł.",
    ]);
  });

  it("nowemu użytkownikowi podpowiada pierwszy krok", () => {
    expect(message(0, 0)[0]).toBe("Grudzień czeka na pierwszy wpis");
    expect(message(0, 5_000)).toEqual([
      "Grudzień czeka na pierwszy przychód",
      "Wydatki w tym miesiącu: 50 zł. Gdy dodasz wypłatę, zobaczysz tu, ile z niej zostaje.",
    ]);
    expect(message(0, 0, [["2026-12-24", -5_000]])[1]).toMatch(/^Zaplanowane płatności: 50 zł\./);
  });
});

describe("daysLeftLabel", () => {
  it("odmienia dni", () => {
    expect([0, 1, 2, 8, 12, 22].map(daysLeftLabel)).toEqual([
      "ostatni dzień",
      "został 1 dzień",
      "zostały 2 dni",
      "zostało 8 dni",
      "zostało 12 dni",
      "zostały 22 dni",
    ]);
  });
});
