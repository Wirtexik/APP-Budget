import { describe, expect, it } from "vitest";

import { parseGoalInput, parseMoveInput, parsePayoutInput, parsePiggyInput } from "@/lib/goal-input";
import type { Goal } from "@/lib/goals";

const TODAY = "2026-12-23";
const ID = "11111111-1111-4111-8111-111111111111";
const ACCOUNT = "22222222-2222-4222-8222-222222222222";
const old: Goal = {
  id: ID,
  name: "Wakacje",
  icon: null,
  target: 6000,
  deadline: "2026-12-01",
  account_id: ACCOUNT,
  opening_amount: 0,
  closed_on: null,
  is_piggy: false,
  created_at: TODAY,
};

describe("parseGoalInput", () => {
  const good = { name: " Wakacje ", icon: "plane", target: "6 000", deadline: "2027-07-01", accountId: ACCOUNT, opening: "300,50" };
  const error = (patch: Record<string, unknown>, previous: Goal | null = null) => {
    const result = parseGoalInput({ ...good, ...patch }, TODAY, previous);
    return result.ok ? null : result.error;
  };

  it("przyjmuje cel; termin, kwota na start i ikona są opcjonalne", () => {
    expect(parseGoalInput(good, TODAY, null)).toEqual({
      ok: true,
      value: { name: "Wakacje", icon: "plane", target: 6000, deadline: "2027-07-01", accountId: ACCOUNT, opening: 300.5 },
    });
    for (const opening of ["", "0", "0,00", undefined]) {
      expect(parseGoalInput({ ...good, opening, deadline: "", icon: "smok" }, TODAY, null)).toMatchObject({
        value: { opening: 0, deadline: null, icon: null },
      });
    }
  });

  it("odrzuca błędne i podrobione dane", () => {
    expect(error({ name: " " })).toBe("Podaj nazwę celu.");
    expect(error({ name: "x".repeat(41) })).toMatch(/40/);
    expect(error({ name: "skarbonka" })).toMatch(/inną nazwę/);
    expect(error({ target: "" })).toBe("Podaj, ile chcesz uzbierać.");
    expect(error({ target: "0" })).toMatch(/kwotę/);
    expect(error({ deadline: "2026-02-30" })).toBe("Popraw termin.");
    expect(error({ accountId: "main" })).toMatch(/Wybierz konto/);
    expect(error({ opening: "abc" })).toMatch(/odłożoną wcześniej/);
    expect([null, "tekst", 5, []].map((raw) => parseGoalInput(raw, TODAY, null).ok)).toEqual([false, false, false, false]);
  });

  it("termin musi być w przyszłości, chyba że stary cel już go miał", () => {
    expect(error({ deadline: TODAY })).toBe("Termin musi być w przyszłości.");
    expect(error({ deadline: "2026-12-01" }, old)).toBeNull();
    expect(error({ deadline: "2026-12-02" }, old)).toBe("Termin musi być w przyszłości.");
  });

  it("skarbonka nie musi mieć kwoty ani terminu", () => {
    expect(parsePiggyInput({ target: "", deadline: "" }, TODAY, old)).toEqual({ ok: true, value: { target: null, deadline: null } });
    expect(parsePiggyInput({ target: "1500", name: "Inna" }, TODAY, old)).toEqual({ ok: true, value: { target: 1500, deadline: null } });
    expect(parsePiggyInput({ target: "-1" }, TODAY, old).ok).toBe(false);
  });
});

describe("wpłaty i wypłaty", () => {
  const good = { goalId: ID, amount: "500", accountId: null, date: TODAY };
  const error = (patch: Record<string, unknown>) => {
    const result = parseMoveInput({ ...good, ...patch }, false, TODAY);
    return result.ok ? null : result.error;
  };

  it("bez wybranego konta to konto główne", () => {
    expect(parseMoveInput(good, true, TODAY)).toEqual({
      ok: true,
      value: { goalId: ID, amount: 500, accountId: null, date: TODAY, out: true },
    });
  });

  it("odrzuca błędne dane i datę z przyszłości", () => {
    expect(error({ amount: "" })).toMatch(/kwotę/);
    expect(error({ goalId: null })).toBe("Wybierz cel.");
    expect(error({ accountId: "main" })).toBe("Wybierz konto.");
    expect(error({ date: "" })).toBe("Podaj datę.");
    expect(error({ date: "2026-12-24" })).toBe("Data nie może być z przyszłości.");
  });

  it("koniec celu przyjmuje także zero, ale nie ułamek grosza ani minus", () => {
    const payout = (amount: unknown) => parsePayoutInput({ amount, accountId: ACCOUNT, date: TODAY }, TODAY).ok;
    expect([0, 42_000, 0.5, -1, "42000", null].map(payout)).toEqual([true, true, false, false, false, false]);
  });
});
