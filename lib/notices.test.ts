import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/budget";
import type { Payment } from "@/lib/dashboard";
import type { GoalChange, SavedGoal } from "@/lib/goals";
import type { LimitStatus } from "@/lib/limits";
import { noticesOf } from "@/lib/notices";

const TODAY = "2026-12-23";
const plain = (text: string) => text.replace(/\s/g, " ");
const fun: Category = { id: "fun", name: "Rozrywka", type: "wydatek" };
const bills: Category = { id: "bills", name: "Rachunki", type: "wydatek" };

const limit = (used: number, patch: Partial<LimitStatus> = {}): LimitStatus => ({
  category: fun,
  limit: 35_000,
  used,
  planned: 0,
  saving: false,
  ...patch,
});
const payment = (date: string, amount = -7_900, title = "Internet"): Payment => ({
  key: `r:${date}`,
  date,
  title,
  category: bills,
  amount,
});
const goal = (saved: number, patch: Partial<SavedGoal> = {}): SavedGoal => ({
  id: "g",
  name: "Wakacje",
  icon: null,
  target: 6000,
  deadline: null,
  account_id: "a",
  opening_amount: 0,
  closed_on: null,
  is_piggy: false,
  created_at: TODAY,
  saved,
  ...patch,
});
const change = (amount: number, date = TODAY): GoalChange => ({ goalId: "g", amount, date });

const notices = (patch: Partial<Parameters<typeof noticesOf>[0]>) =>
  noticesOf({ limits: [], payments: [], goals: [], changes: [], today: TODAY, ...patch }).map(
    ({ key, title, text }) => [key, plain(title), plain(text)]
  );

describe("powiadomienia informacyjne", () => {
  it("przekroczony limit, osobno w każdym miesiącu i dla każdej kwoty limitu", () => {
    expect(notices({ limits: [limit(36_800), limit(35_000), limit(90_000, { saving: true })] })).toEqual([
      ["limit:fun:2026-12:35000", "Limit Rozrywka przekroczony", "O 18 zł. Wydane 368 z 350 zł."],
    ]);
  });

  it("tylko jutrzejsze płatności, bez wpływów", () => {
    const payments = [
      payment(TODAY),
      payment("2026-12-24"),
      payment("2026-12-24", -5_050, "Rachunki"),
      payment("2026-12-24", 700_000, "Wypłata"),
      payment("2026-12-25"),
    ];
    expect(notices({ payments })).toEqual([
      ["payment:r:2026-12-24:2026-12-24", "Jutro: Internet", "79 zł · Rachunki"],
      ["payment:r:2026-12-24:2026-12-24", "Jutro: Rachunki", "50,50 zł"],
    ]);
  });

  it("cel po przejściu progu, z dzisiejszym procentem", () => {
    // Tydzień temu 45%, dziś 70%: minął próg 50%.
    expect(notices({ goals: [goal(420_000)], changes: [change(150_000, "2026-12-20")] })).toEqual([
      ["goal:g:50", "Cel „Wakacje” ma już 70%", "4 200 z 6 000 zł, brakuje 1 800 zł."],
    ]);
    // Kilka progów naraz to jedno powiadomienie, o najwyższym.
    expect(notices({ goals: [goal(600_000)], changes: [change(600_000)] })).toEqual([
      ["goal:g:100", "Cel „Wakacje” osiągnięty", "Masz 6 000 z 6 000 zł."],
    ]);
  });

  it("milczy o celu bez zmian, sprzed ponad tygodnia, zakończonym i bez kwoty", () => {
    const old = [change(150_000, "2026-12-16")];
    expect(notices({ goals: [goal(420_000)] })).toEqual([]);
    expect(notices({ goals: [goal(420_000)], changes: old })).toEqual([]);
    expect(notices({ goals: [goal(420_000, { closed_on: TODAY })], changes: [change(420_000)] })).toEqual([]);
    expect(notices({ goals: [goal(420_000, { target: null })], changes: [change(420_000)] })).toEqual([]);
    expect(notices({ goals: [goal(300_000)], changes: [change(-150_000)] })).toEqual([]);
  });

  it("klucz mieści się w kolumnie", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const [[key]] = notices({ limits: [limit(9_999_999_999, { category: { ...fun, id }, limit: 9_999_999_998 })] });
    expect(key.length).toBeLessThanOrEqual(120);
  });
});
