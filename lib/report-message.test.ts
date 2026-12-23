import { describe, expect, it } from "vitest";

import type { CategoryTrend, YearMonth } from "@/lib/analytics";
import type { Category } from "@/lib/budget";
import {
  monthReport,
  onCategory,
  reportFigures,
  weeksSentence,
  yearReport,
  type MonthFacts,
  type YearFacts,
} from "@/lib/report-message";

const category = (name: string): Category => ({ id: name, name, type: "wydatek" });
const trend = (name: string, total: number, before = 0): CategoryTrend => ({
  category: category(name),
  ids: [name],
  total: total * 100,
  before: before * 100,
  months: [],
});
/** Kwoty mają twarde spacje, a w testach wygodniej pisać zwykłe. */
const plain = (text: string) => text.replaceAll("\u00a0", " ");
const read = ({ label, title, text }: ReturnType<typeof monthReport>) => ({
  label,
  title: plain(title.filter(Boolean).join(" ")),
  text: plain(text),
});

describe("onCategory", () => {
  it("odmienia domyślną kategorię, a własnej nie zmienia", () => {
    expect(["Rachunki", "Rozrywka", "Zdrowie", " Siłownia"].map((name) => onCategory(category(name)))).toEqual([
      "na Rachunki",
      "na Rozrywkę",
      "na Zdrowie",
      "na kategorię Siłownia",
    ]);
  });
});

describe("raport miesiąca", () => {
  const facts: MonthFacts = {
    month: "2026-12",
    today: "2026-12-23",
    income: 8200_00,
    expenses: 4096_00,
    saved: 600_00,
    categories: [trend("Rachunki", 1640, 1720), trend("Jedzenie", 1486, 1402), trend("Rozrywka", 368, 262)],
    before: 4208_00,
    waitsFor: null,
  };

  it("porównuje z tym samym dniem poprzedniego miesiąca", () => {
    expect(read(monthReport(facts))).toEqual({
      label: "Raport grudnia, do dziś",
      title: "Grudzień jest o 3% tańszy niż listopad",
      text: "Wydane 4 096 zł, a do 23. dnia listopada było 4 208 zł. Najwięcej poszło na Rachunki: 1 640 zł, czyli 40% wydatków. Największy wzrost: Rozrywka, o 106 zł.",
    });
  });

  it("w pierwszym miesiącu mówi, na co poszło najwięcej i kiedy będzie porównanie", () => {
    const first = { ...facts, month: "2027-01", today: "2027-01-23", before: null, waitsFor: "2027-02" };
    expect(read(monthReport(first))).toEqual({
      label: "Raport stycznia, do dziś",
      title: "Najwięcej poszło na Rachunki",
      text: "To 1 640 zł z 4 096 zł, czyli 40% wydatków. Na drugim miejscu: Jedzenie, 1 486 zł. Od lutego raport porówna też miesiąc z poprzednim.",
    });
  });

  it("o minionym miesiącu mówi w czasie przeszłym i porównuje całe miesiące", () => {
    const report = read(monthReport({ ...facts, month: "2025-11", before: 3000_00 }));
    expect(report.label).toBe("Raport listopada 2025");
    expect(report.title).toBe("Listopad był o 37% droższy niż październik");
    expect(report.text).toContain("Wydane 4 096 zł, a w październiku 3 000 zł.");
  });

  it("ostatniego dnia porównuje już całe miesiące", () => {
    expect(read(monthReport({ ...facts, today: "2026-12-31" })).text).toContain("a w listopadzie 4 208 zł.");
  });

  it("wielkie różnice podaje w razach, a równe kwoty bez procentów", () => {
    const title = (before: number) => read(monthReport({ ...facts, before })).title;
    expect(title(1000_00)).toBe("Grudzień jest ponad 4 razy droższy niż listopad");
    expect(title(2000_00)).toBe("Grudzień jest o 105% droższy niż listopad");
    expect(title(4096_00)).toBe("Grudzień jest tak samo drogi jak listopad");
  });

  it("z jedną kategorią nie liczy procentów ani wzrostu", () => {
    const single = { ...facts, expenses: 1640_00, categories: [trend("Rachunki", 1640, 1000)] };
    expect(read(monthReport(single)).text).toBe(
      "Wydane 1 640 zł, a do 23. dnia listopada było 4 208 zł. Wszystko poszło na Rachunki."
    );
    expect(read(monthReport({ ...single, before: null })).text).toBe(
      "To wszystkie wydatki tego miesiąca, razem 1 640 zł."
    );
  });

  it("o drobnym wzroście nie wspomina", () => {
    const same = [trend("Rachunki", 1640, 1630), trend("Jedzenie", 1486, 1480)];
    expect(read(monthReport({ ...facts, categories: same })).text).not.toContain("wzrost");
  });

  it("miesiąc bez wydatków albo bez niczego też ma zdanie", () => {
    const none = { ...facts, expenses: 0, categories: [] };
    const title = (patch: Partial<MonthFacts>) => read(monthReport({ ...none, ...patch })).title;
    expect(title({})).toBe("Grudzień na razie bez wydatków");
    expect(title({ month: "2026-10" })).toBe("Październik bez wydatków");
    expect(title({ income: 0, saved: 0 })).toBe("Grudzień czeka na pierwszy wpis");
    expect(title({ income: 0, saved: 0, month: "2026-10" })).toBe("Październik bez wpisów");
  });
});

describe("raport roku", () => {
  const month = (key: string, expenses: number, known = true): YearMonth => ({
    month: `2026-${key}`,
    income: 7000_00,
    expenses: expenses * 100,
    known,
  });
  const months = [month("01", 5240), month("02", 4580), month("08", 5580), month("12", 4096)];
  const facts: YearFacts = {
    year: "2026",
    today: "2026-12-23",
    income: 28000_00,
    expenses: 19496_00,
    saved: 0,
    categories: [trend("Rachunki", 6860), trend("Jedzenie", 5000)],
    months,
    full: months.slice(0, 3),
    averageFrom: "2026-03",
  };

  it("podaje średnią, najdroższy i najtańszy miesiąc", () => {
    expect(read(yearReport(facts))).toEqual({
      label: "Raport roku 2026, do dziś",
      title: "Średnio 5 133 zł miesięcznie",
      text: "Od stycznia wydane 19 496 zł, najwięcej na Rachunki: 6 860 zł. Najdroższy był sierpień (5 580 zł), a najtańszy luty (4 580 zł).",
    });
    expect(read(yearReport({ ...facts, today: "2027-02-01" })).text).toContain("W całym roku wydane");
  });

  it("w styczniu mówi, że rok się zaczyna i kiedy pojawi się średnia", () => {
    const start = { ...facts, today: "2026-01-23", months: [month("01", 4096)], full: [], expenses: 4096_00 };
    expect(read(yearReport(start))).toMatchObject({
      title: "Rok dopiero się zaczyna",
      text: "Od stycznia wydane 4 096 zł, najwięcej na Rachunki. W marcu zobaczysz tu średnią i najdroższy miesiąc.",
    });
  });

  it("kto zaczął w listopadzie, dla tego rok się nie zaczyna", () => {
    const late = {
      ...facts,
      months: [month("10", 0, false), month("11", 3000), month("12", 1000)],
      full: [month("11", 3000)],
      expenses: 4000_00,
      averageFrom: "2027-01",
    };
    expect(read(yearReport(late))).toMatchObject({
      title: "Wydane 4 000 zł od listopada",
      text: "Najwięcej poszło na Rachunki: 6 860 zł, czyli 172% wydatków.",
    });
    expect(read(yearReport({ ...late, today: "2027-05-05" })).title).toBe("Wydane 4 000 zł w 2026 roku");
  });

  it("pusty rok ma zdanie", () => {
    const none = { ...facts, income: 0, expenses: 0, categories: [], full: [], months: [] };
    expect(read(yearReport(none)).title).toBe("Rok 2026 czeka na pierwszy wpis");
    expect(read(yearReport({ ...none, today: "2027-05-05" })).title).toBe("Rok 2026 bez wpisów");
  });
});

describe("liczby i tygodnie", () => {
  it("przychody bez wydatków i odłożonych dają to, co zostało", () => {
    expect(reportFigures({ income: 8200_00, expenses: 4096_00, saved: 600_00 })).toEqual([
      { label: "przychody", value: 8200_00 },
      { label: "wydatki", value: 4096_00 },
      { label: "odłożone", value: 600_00 },
      { label: "zostało", value: 3504_00 },
    ]);
    expect(reportFigures({ income: 100_00, expenses: 400_00, saved: -50_00 }).slice(2)).toEqual([
      { label: "wróciło z celów", value: 50_00 },
      { label: "ponad przychody", value: 250_00 },
    ]);
    expect(reportFigures({ income: 0, expenses: 400_00, saved: 0 })).toHaveLength(2);
  });

  it("najdroższy tydzień z największym wydatkiem", () => {
    const bar = { first: 1, last: 7, total: 1790_00, before: 0, phase: "past" as const };
    expect(plain(weeksSentence(bar, { title: "Czynsz", amount: 1200_00 }, null))).toBe(
      "Najwięcej w dniach 1–7: 1 790 zł, w tym Czynsz 1 200 zł."
    );
    expect(plain(weeksSentence(bar, { title: "Czynsz", amount: 1790_00 }, "2027-02"))).toBe(
      "Najwięcej w dniach 1–7: Czynsz, 1 790 zł. Od lutego obok stanie poprzedni miesiąc."
    );
  });
});
