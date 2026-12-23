import { describe, expect, it } from "vitest";

import { parsePayInput, parseRuleInput, shownDate, type RuleFormValues } from "@/lib/recurring-input";
import type { Rule } from "@/lib/recurring-plan";

const TODAY = "2026-12-23";
const ACCOUNT = "33333333-3333-4333-8333-333333333333";

const values = (over: Partial<Record<keyof RuleFormValues, unknown>> = {}) => ({
  amount: "79",
  type: "wydatek",
  categoryValue: "default:wydatek:Rachunki",
  accountId: ACCOUNT,
  description: " Internet ",
  frequency: "monthly",
  intervalCount: 1,
  nextDate: "2026-12-24",
  endMode: "never",
  endDate: "",
  times: "",
  ...over,
});
const saved = (over: Partial<Rule> = {}): Rule => ({
  id: "r",
  category_id: "c",
  account_id: null,
  amount: 79,
  description: "Internet",
  frequency: "monthly",
  interval_count: 1,
  start_date: "2026-01-24",
  end_date: null,
  max_occurrences: null,
  is_active: true,
  run_index: 11,
  occurrences_count: 11,
  next_run_date: "2026-12-24",
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});
const parse = (over = {}, rule: Rule | null = null) => parseRuleInput(values(over), TODAY, rule);
const errorOf = (over = {}, rule: Rule | null = null) => {
  const result = parse(over, rule);
  return result.ok ? null : result.error;
};
const payloadOf = (over = {}, rule: Rule | null = null) => {
  const result = parse(over, rule);
  if (!result.ok) throw new Error(result.error);
  return result.value.payload;
};

describe("parseRuleInput: nowa płatność", () => {
  it("zamienia formularz na kolumny bazy", () => {
    expect(parse()).toEqual({
      ok: true,
      value: {
        type: "wydatek",
        categoryValue: "default:wydatek:Rachunki",
        accountId: ACCOUNT,
        payload: {
          amount: 79,
          description: "Internet",
          frequency: "monthly",
          interval_count: 1,
          start_date: "2026-12-24",
          end_date: null,
          max_occurrences: null,
        },
      },
    });
  });

  it("zakończenie: data albo liczba razy, nigdy oba", () => {
    expect(payloadOf({ endMode: "date", endDate: "2027-06-30", times: "5" })).toMatchObject({ end_date: "2027-06-30", max_occurrences: null });
    expect(payloadOf({ endMode: "count", endDate: "2027-06-30", times: "5" })).toMatchObject({ end_date: null, max_occurrences: 5 });
  });

  it("mówi, co poprawić, po kolei", () => {
    expect([
      errorOf({ amount: "0" }),
      errorOf({ type: "inny" }),
      errorOf({ description: "x".repeat(201) }),
      errorOf({ categoryValue: null }),
      errorOf({ accountId: "moje" }),
      errorOf({ frequency: "hourly" }),
      errorOf({ intervalCount: 1.5 }),
      errorOf({ nextDate: "" }),
      errorOf({ nextDate: "2027-02-30" }),
      errorOf({ nextDate: "2026-12-22" }),
      errorOf({ endMode: "date", endDate: "" }),
      errorOf({ endMode: "date", endDate: "2026-12-23" }),
      errorOf({ endMode: "count", times: "0" }),
      errorOf({ endMode: "count", times: "99999" }),
    ]).toEqual([
      "Podaj kwotę od 0,01 do 99 999 999,99 zł (najwyżej 2 miejsca po przecinku).",
      "Wybierz wydatek albo przychód.",
      "Opis może mieć najwyżej 200 znaków.",
      "Wybierz kategorię.",
      "Wybierz konto.",
      "Wybierz, jak często.",
      "Odstęp musi być liczbą od 1 do 100.",
      "Podaj datę najbliższej płatności.",
      "Podaj datę najbliższej płatności.",
      "Najbliższa płatność nie może być w przeszłości.",
      "Podaj datę zakończenia.",
      "Koniec nie może być przed najbliższą płatnością.",
      "Podaj, ile razy.",
      "Liczba wykonań musi być liczbą od 1 do 10000.",
    ]);
  });

  it("nie ufa kształtowi danych", () => {
    for (const raw of [null, "x", 5, [], {}]) expect(parseRuleInput(raw, TODAY, null).ok).toBe(false);
  });
});

describe("parsePayInput", () => {
  const pay = { amount: "500", accountId: ACCOUNT, date: "2026-12-15", term: "2026-12-20" };

  it("przyjmuje każdy prawdziwy dzień, także przyszły", () => {
    expect(parsePayInput(pay)).toEqual({ ok: true, value: { amount: 500, accountId: ACCOUNT, date: "2026-12-15", term: "2026-12-20" } });
    expect(parsePayInput({ ...pay, date: "2026-12-29", accountId: null }).ok).toBe(true);
  });

  it("odrzuca złą kwotę, dzień, konto i termin", () => {
    const errors = [{ amount: "" }, { date: "" }, { date: "2026-02-30" }, { accountId: "x" }, { term: "jutro" }].map((over) => {
      const result = parsePayInput({ ...pay, ...over });
      return result.ok ? null : result.error;
    });
    expect(errors).toEqual(["Podaj kwotę od 0,01 do 99 999 999,99 zł (najwyżej 2 miejsca po przecinku).", "Podaj dzień płatności.", "Podaj dzień płatności.", "Wybierz konto.", "Niepoprawny termin."]);
    expect(parsePayInput(null).ok).toBe(false);
  });
});

describe("parseRuleInput: zmiana", () => {
  it("nietknięty termin zostawia dawny start, więc rytm się nie zmienia", () => {
    expect(payloadOf({ amount: "89" }, saved())).toMatchObject({ amount: 89, start_date: "2026-01-24" });
    // Ostatni dzień miesiąca: w lutym termin jest 28., a zlecenie dalej trzyma się 31.
    const monthEnd = saved({ start_date: "2026-01-31", next_run_date: "2027-02-28" });
    expect(payloadOf({ nextDate: "2027-02-28" }, monthEnd).start_date).toBe("2026-01-31");
  });

  it("nowy termin albo inna częstotliwość liczą się od daty, którą widać", () => {
    expect(payloadOf({ nextDate: "2027-01-12" }, saved()).start_date).toBe("2027-01-12");
    expect(payloadOf({ frequency: "yearly" }, saved())).toMatchObject({ frequency: "yearly", start_date: "2026-12-24" });
  });

  it("„ile razy jeszcze” dolicza to, co już się wykonało", () => {
    expect(payloadOf({ endMode: "count", times: "4" }, saved()).max_occurrences).toBe(15);
  });

  it("wstrzymane i zakończone nie pokazują terminu, a puste pole zostawia dawny rytm", () => {
    const paused = saved({ is_active: false, next_run_date: "2026-10-24" });
    const finished = saved({ next_run_date: null });
    expect([shownDate(saved()), shownDate(paused), shownDate(finished)]).toEqual(["2026-12-24", "", ""]);
    expect(payloadOf({ nextDate: "" }, paused).start_date).toBe("2026-01-24");
    expect(payloadOf({ nextDate: "", endMode: "date", endDate: "2027-06-30" }, finished)).toMatchObject({ start_date: "2026-01-24", end_date: "2027-06-30" });
    expect(payloadOf({ nextDate: "2027-02-01" }, paused).start_date).toBe("2027-02-01");
  });
});
