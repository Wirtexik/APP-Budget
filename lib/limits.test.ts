import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import type { FlowRow, Payment } from "@/lib/dashboard";
import {
  isOverLimit,
  limitLabel,
  limitPlan,
  limitStatuses,
  limitUsage,
  mostUsed,
  usedPercent,
  type LimitStatus,
} from "@/lib/limits";

const TODAY = "2026-12-23";
const plain = (text: string) => text.replace(/\s/g, " ");

const expense = (name: string, monthly_limit: number | null, id = name): Category => ({
  id,
  name,
  type: "wydatek",
  monthly_limit,
});
const row = (category_id: string, amount: number, date = TODAY): FlowRow => ({
  category_id,
  amount,
  date,
});
const payment = (category: Category, amount: number, date = "2026-12-28"): Payment => ({
  key: `${category.id}:${date}`,
  date,
  title: category.name,
  category,
  amount,
});

const food = expense("Jedzenie", 1800);
const bills = expense("Rachunki", 1900);
const fun = expense("Rozrywka", null);
const piggy = expense("Skarbonka", 600);

describe("limitStatuses", () => {
  it("liczy wydatki od początku miesiąca do dziś i płatności do jego końca", () => {
    const [status, ...rest] = limitStatuses(
      [food, fun],
      [
        row("Jedzenie", 100.1),
        row("Jedzenie", 200.2, "2026-12-01"),
        row("Jedzenie", 999, "2026-11-30"),
        row("Jedzenie", 999, "2026-12-24"),
        row("Rozrywka", 50),
      ],
      [
        payment(food, -5_000),
        payment(food, -7_000, "2026-12-31"),
        payment(food, -9_000, "2027-01-01"),
        payment(fun, -1_000),
      ],
      0,
      TODAY
    );
    expect(status).toEqual({ category: food, limit: 180_000, used: 30_030, planned: 12_000, saving: false });
    expect(rest).toEqual([]);
  });

  it("stare duplikaty nazwy liczą się razem, w jednym wierszu", () => {
    const categories = [expense("Ogród", 300, "a"), expense(" ogrod", 300, "b")];
    const statuses = limitStatuses(categories, [row("a", 10), row("b", 5)], [], 0, TODAY);
    expect(statuses.map(({ used, limit }) => [used, limit])).toEqual([[1_500, 30_000]]);
  });

  it("pomija przychody z limitem, który został po zmianie typu kategorii", () => {
    const changed: Category = { ...food, type: "przychod" };
    expect(limitStatuses([changed], [row("Jedzenie", 10)], [], 0, TODAY)).toEqual([]);
  });

  it("plan odkładania wypełniają wpłaty na wszystkie cele, a nie same wpisy skarbonki", () => {
    const [plan] = limitStatuses([piggy], [row("Skarbonka", 50)], [payment(piggy, -10_000)], 45_000, TODAY);
    expect(plan).toMatchObject({ used: 45_000, planned: 10_000, saving: true });
  });

  it("domyślne idą w swojej kolejności, potem własne, a plan odkładania na końcu", () => {
    const categories = [expense("Żagle", 1), piggy, expense("Auto", 1), bills, food];
    expect(limitStatuses(categories, [], [], 0, TODAY).map(({ category }) => category.name)).toEqual([
      "Jedzenie",
      "Rachunki",
      "Auto",
      "Żagle",
      "Skarbonka",
    ]);
  });
});

const status = (limit: number, used: number, extra: Partial<LimitStatus> = {}): LimitStatus => ({
  category: food,
  limit,
  used,
  planned: 0,
  saving: false,
  ...extra,
});

describe("limitLabel", () => {
  it("mówi, ile zostało albo o ile za dużo", () => {
    const label = (limit: number, used: number, saving = false) => plain(limitLabel(status(limit, used, { saving })));
    expect(label(180_000, 148_600)).toBe("zostało 314 zł z 1 800 zł");
    expect(label(35_000, 34_999)).toBe("zostało 0,01 zł z 350 zł");
    expect(label(35_000, 36_800)).toBe("18 zł ponad limit");
    expect(label(35_000, 35_000)).toBe("limit wykorzystany");
    expect(label(60_000, 20_000, true)).toBe("do odłożenia 400 zł z 600 zł");
    expect(label(60_000, 60_000, true)).toBe("wpłacone w całości");
    expect(label(60_000, 70_050, true)).toBe("100,50 zł więcej niż w planie");
  });

  it("w dymku podaje obie kwoty", () => {
    expect([status(35_000, 36_800), status(180_000, 148_635)].map(limitUsage).map(plain)).toEqual([
      "368 z 350 zł",
      "1 486,35 z 1 800 zł",
    ]);
  });

  it("przekroczony jest dopiero limit z groszem ponad, a plan odkładania nigdy", () => {
    expect(isOverLimit(status(100, 100))).toBe(false);
    expect(isOverLimit(status(100, 101))).toBe(true);
    expect(isOverLimit(status(100, 101, { saving: true }))).toBe(false);
  });
});

describe("limitPlan", () => {
  it("sumuje limity wydatków, bez planu odkładania", () => {
    expect(
      limitPlan([
        status(180_000, 148_600, { planned: 1_000 }),
        status(35_000, 36_800),
        status(60_000, 10_000, { saving: true, planned: 20_000 }),
      ])
    ).toEqual({ spending: { limit: 215_000, used: 185_400, planned: 1_000 }, toSave: 30_000 });
  });

  it("bez limitów wydatków nie ma sumy, a wypełniony plan niczego nie rezerwuje", () => {
    expect(limitPlan([])).toEqual({ spending: null, toSave: 0 });
    expect(limitPlan([status(60_000, 90_000, { saving: true })])).toEqual({ spending: null, toSave: 0 });
  });
});

describe("wokół pierścienia", () => {
  it("stoją najbardziej wykorzystane limity, w kolejności z listy", () => {
    const list = [status(100, 10), status(100, 90), status(1_000, 200), status(100, 150)];
    expect(mostUsed(list, 2)).toEqual([list[1], list[3]]);
    expect(mostUsed(list, 6)).toEqual(list);
  });

  it("procent jest zaokrąglony", () => {
    expect(usedPercent({ limit: 545_000, used: 469_600 })).toBe(86);
  });
});
