import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import { monthOutlook, type MonthPlan, type Payment } from "@/lib/dashboard";
import { daysLeftLabel, monthMessage } from "@/lib/month-message";

const bills: Category = { id: "bills", name: "Rachunki", type: "wydatek" };

const message = (
  income: number,
  expenses: number,
  planned: [date: string, amount: number][] = [],
  today = "2026-12-23",
  plan?: MonthPlan
) => {
  const payments = planned.map(([date, amount]): Payment => ({
    key: date,
    date,
    title: "Płatność",
    category: bills,
    amount,
  }));
  const { title, text } = monthMessage(
    monthOutlook({ income, expenses }, payments, today, plan),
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

describe("monthMessage z limitami", () => {
  const limited = (
    income: number,
    expenses: number,
    limit: number,
    // `outgoing` – wszystkie płatności, `planned` – tylko te z kategorii z limitem.
    options: { planned?: number; outgoing?: number; toSave?: number } = {}
  ) => {
    const { planned = 0, outgoing = planned, toSave = 0 } = options;
    return message(income, expenses, outgoing ? [["2026-12-24", -outgoing]] : [], "2026-12-23", {
      spending: { limit, used: expenses, planned },
      toSave,
      saved: 0,
    });
  };

  it("mówi, że kwota wynika z limitów", () => {
    expect(limited(820_000, 469_600, 545_000, { planned: 27_500 })).toEqual([
      "Grudzień idzie zgodnie z planem",
      "Po zaplanowanych płatnościach zostaje w limitach 479 zł, czyli około 59 zł dziennie do końca miesiąca.",
    ]);
    expect(limited(0, 0, 80_000)[1]).toBe(
      "Do końca miesiąca zostaje w limitach 800 zł, czyli około 100 zł dziennie."
    );
  });

  it("mówi, gdy z przychodów zostaje mniej niż w limitach", () => {
    expect(limited(100_000, 60_000, 200_000)[1]).toBe(
      "Do końca miesiąca zostaje 400 zł, mniej niż w limitach, czyli około 50 zł dziennie."
    );
    expect(limited(500_000, 300_000, 480_000, { planned: 10_000, toSave: 60_000 })[1]).toBe(
      "Po zaplanowanych płatnościach oraz odłożeniu 600 zł zostaje 1 300 zł, mniej niż w limitach, czyli około 162 zł dziennie do końca miesiąca."
    );
  });

  it("nazywa przekroczone limity", () => {
    expect(limited(900_000, 212_000, 200_000, { planned: 5_000 })).toEqual([
      "Grudzień jest ponad limitem",
      "Wydatki w kategoriach z limitem są o 120 zł większe niż limity. Przed Tobą jeszcze płatności na 50 zł.",
    ]);
    expect(limited(900_000, 180_000, 200_000, { planned: 32_000 })).toEqual([
      "W limitach zabraknie 120 zł",
      "Na dziś zostaje w nich 200 zł, a do końca miesiąca zaplanowane są płatności na 320 zł.",
    ]);
  });

  it("mówi, o które płatności chodzi, gdy tylko część jest z limitem", () => {
    const some = { planned: 6_700, outgoing: 27_500 };
    expect(limited(820_000, 36_800, 60_000, some)[1]).toBe(
      "Po zaplanowanych płatnościach z kategorii z limitem zostaje w limitach 165 zł, czyli około 20 zł dziennie do końca miesiąca."
    );
    expect(limited(820_000, 41_800, 40_000, some)[1]).toBe(
      "Wydatki w kategoriach z limitem są o 18 zł większe niż limity. Przed Tobą jeszcze płatności z tych kategorii na 67 zł."
    );
    expect(limited(820_000, 36_800, 40_000, some)[1]).toBe(
      "Na dziś zostaje w nich 32 zł, a do końca miesiąca zaplanowane są płatności z kategorii z limitem na 67 zł."
    );
    // Żadna płatność nie jest z limitem: nie ma o czym mówić.
    expect(limited(820_000, 36_800, 40_000, { outgoing: 27_500 })[1]).toBe(
      "Do końca miesiąca zostaje w limitach 32 zł, czyli około 4 zł dziennie."
    );
  });

  it("ostrzega, gdy nie wystarczy na odkładanie", () => {
    expect(limited(130_000, 100_000, 200_000, { toSave: 60_000 })).toEqual([
      "Na odkładanie zabraknie 300 zł",
      "Do końca miesiąca zostaje 300 zł, a do odłożenia z planu jest jeszcze 600 zł.",
    ]);
  });

  it("kwoty poniżej złotówki podaje z groszami", () => {
    expect(limited(900_000, 200_040, 200_000)[1]).toBe(
      "Wydatki w kategoriach z limitem są o 0,40 zł większe niż limity."
    );
  });
});

describe("monthMessage z odkładaniem", () => {
  const saving = (income: number, expenses: number, saved: number, planned: [string, number][] = []) =>
    message(income, expenses, planned, "2026-12-23", { spending: null, toSave: 0, saved });

  it("odłożone pieniądze nie są do wydania", () => {
    expect(saving(500_000, 300_000, 40_000)[1]).toBe(
      "Do końca miesiąca zostaje 1 600 zł, czyli około 200 zł dziennie."
    );
  });

  it("nie nazywa odłożonych pieniędzy wydatkiem", () => {
    expect(saving(200_000, 150_000, 70_000)).toEqual([
      "Grudzień jest na minusie",
      "Wydatki i odłożone pieniądze są razem o 200 zł większe niż przychody.",
    ]);
    expect(saving(0, 0, 5_000)).toEqual([
      "Grudzień czeka na pierwszy przychód",
      "Odłożone w tym miesiącu: 50 zł. Gdy dodasz wypłatę, zobaczysz tu, ile z niej zostaje.",
    ]);
  });

  it("wypłata z celu to pieniądze do wydania, a nie przychód", () => {
    expect(saving(0, 30_000, -50_000)[1]).toBe("Do końca miesiąca zostaje 200 zł, czyli około 25 zł dziennie.");
    expect(saving(0, 80_000, -50_000)[1]).toBe(
      "Wydatki są o 300 zł większe niż przychody i wypłaty z celów."
    );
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
