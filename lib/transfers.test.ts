import { describe, expect, it } from "vitest";

import type { AccountWithBalance } from "@/lib/accounts";
import { settle, transferMovement } from "@/lib/balance-question";
import { parseTransferInput, type TransferInput } from "@/lib/transfer-input";
import { shortageMessage, transferMessage, transferTitle, type Transfer } from "@/lib/transfers";

const MAIN = "33333333-3333-4333-8333-333333333333";
const CARD = "44444444-4444-4444-8444-444444444444";
const TODAY = "2026-12-23";
const plain = (text: string) => text.replace(/\s/g, " ");

const account = (id: string, name: string, balance: number): AccountWithBalance => ({
  id,
  name,
  kind: "bank",
  icon: null,
  color: null,
  is_main: id === MAIN,
  is_hidden: false,
  opening_date: "2026-12-01",
  opening_at: null,
  opening_complete: false,
  balance,
});
const main = account(MAIN, "Konto główne", 30_000);
const accounts = [main, account(CARD, "Revolut", 0)];
const input = (patch: Partial<TransferInput> = {}): TransferInput => ({
  from: MAIN,
  to: CARD,
  amount: 500,
  date: TODAY,
  fee: null,
  description: null,
  goal: null,
  ...patch,
});

describe("parseTransferInput", () => {
  const good = { from: MAIN, to: CARD, amount: "500", date: TODAY, fee: "2,50", description: " Na wakacje " };
  const error = (patch: Record<string, unknown>) => {
    const result = parseTransferInput({ ...good, ...patch });
    return result.ok ? null : result.error;
  };

  it("przyjmuje transfer z opłatą i opisem; oba są opcjonalne", () => {
    expect(parseTransferInput(good)).toEqual({ ok: true, value: input({ fee: 2.5, description: "Na wakacje" }) });
    for (const fee of ["", "0", "0,00", undefined]) {
      expect(parseTransferInput({ ...good, fee })).toMatchObject({ value: { fee: null } });
    }
  });

  it("odrzuca błędne i podrobione dane", () => {
    expect(error({ to: MAIN })).toBe("Wybierz dwa różne konta.");
    expect(error({ from: "" })).toBe("Wybierz oba konta.");
    expect(error({ amount: " " })).toBe("Podaj kwotę transferu.");
    expect(error({ amount: "-5" })).toMatch(/kwotę od 0,01/);
    expect(error({ fee: "abc" })).toMatch(/opłatę/);
    expect(error({ date: "2026-02-30" })).toBe("Podaj datę.");
    expect(error({ description: "x".repeat(201) })).toMatch(/200/);
    expect([null, "tekst", []].map((raw) => parseTransferInput(raw).ok)).toEqual([false, false, false]);
  });
});

const settled = (next: TransferInput, previous: TransferInput | null = null, balance = main.balance) =>
  settle({
    accounts: [{ ...main, balance }, accounts[1]],
    before: previous ? transferMovement(previous) : [],
    after: transferMovement(next),
    today: TODAY,
    now: new Date(`${TODAY}T12:00:00Z`),
    answer: {},
  }).outcomes;
const NOTHING = { before: 0, after: 0 };
const warning = (...args: Parameters<typeof settled>) => {
  const [{ account, balance, applied }] = settled(...args);
  const message = shortageMessage({ account, balance, reserved: NOTHING, taken: -applied });
  return message && plain(message);
};

describe("ostrzeżenie o saldzie", () => {
  it("podaje, ile jest na koncie, gdy brakuje choćby na opłatę", () => {
    expect(warning(input({ amount: 300 }))).toBeNull();
    expect(warning(input({ amount: 300, fee: 1 }))).toBe("Na koncie Konto główne jest tylko 300,00 zł.");
  });

  it("nie dotyczy transferów, które nie zmieniają dzisiejszego salda", () => {
    expect(warning(input({ date: "2026-12-24" }))).toBeNull();
    expect(warning(input({ date: "2026-11-30" }))).toBeNull();
  });

  it("przy edycji liczy od salda sprzed transferu", () => {
    // Na koncie zostało 300 zł po przelaniu 500 zł, więc było 800 zł.
    expect(warning(input({ amount: 800 }), input())).toBeNull();
    expect(warning(input({ amount: 900 }), input())).toContain("tylko 800,00 zł");
  });

  it("nie pyta o zmianę, która nie pogarsza salda", () => {
    expect(warning(input({ description: "x" }), input(), -20_000)).toBeNull();
    expect(warning(input({ amount: 400 }), input(), -20_000)).toBeNull();
    expect(warning(input({ amount: 501 }), input(), -20_000)).toContain("tylko 300,00 zł");
  });

  it("pieniądze odłożone na cele nie są wolne", () => {
    const warn = (balance: number, before: number, after: number, taken: number) => {
      const message = shortageMessage({ account: main, balance, reserved: { before, after }, taken });
      return message && plain(message);
    };
    // Na koncie 300 zł, z czego 200 zł odłożone. Przelew 100 zł przechodzi, 150 zł już nie.
    expect(warn(20_000, 20_000, 20_000, 10_000)).toBeNull();
    expect(warn(15_000, 20_000, 20_000, 15_000)).toBe(
      "Na koncie Konto główne wolne jest tylko 100,00 zł, reszta jest odłożona na cele."
    );
    // Odłożenie na tym samym koncie nie rusza salda, ale też bierze z wolnych.
    expect(warn(30_000, 20_000, 30_000, 10_000)).toBeNull();
    expect(warn(30_000, 20_000, 31_000, 11_000)).toContain("wolne jest tylko 100,00 zł");
    expect(warn(29_000, 30_000, 30_000, 1_000)).toBe(
      "Na koncie Konto główne nie ma wolnych pieniędzy: wszystkie są odłożone na cele."
    );
  });
});

describe("transferTitle", () => {
  it("wpłata na cel nazywa się inaczej niż transfer", () => {
    const transfer: Transfer = {
      id: "t",
      from_account_id: MAIN,
      to_account_id: CARD,
      amount: 500,
      date: TODAY,
      description: null,
      created_at: TODAY,
      from_moment: null,
      to_moment: null,
      fee: null,
      goal: null,
      goal_out: false,
    };
    const goal = { id: "g", name: "Wakacje", icon: "plane" };
    const title = (patch: Partial<Transfer>) => transferTitle({ ...transfer, ...patch }, accounts);
    expect([title({}), title({ goal }), title({ goal, goal_out: true })]).toEqual([
      "Konto główne → Revolut",
      "Wpłata na cel: Wakacje",
      "Wypłata z celu: Wakacje",
    ]);
  });
});

describe("transferMessage", () => {
  const message = (next: TransferInput, outcomes = settled(next)) => plain(transferMessage(next, accounts, outcomes));

  it("mówi, co się stało z sumą", () => {
    expect(message(input())).toBe("Przelano 500,00 zł: Konto główne → Revolut. Suma na kontach bez zmian.");
    expect(message(input({ fee: 2.5 }))).toBe("Przelano 500,00 zł: Konto główne → Revolut, opłata 2,50 zł");
  });

  it("nie twierdzi, że suma się nie zmieniła, gdy jedno konto już to uwzględniało", () => {
    const later = [main, { ...accounts[1], opening_date: "2026-12-10" }];
    const old = input({ date: "2026-12-05" });
    const outcomes = settle({ accounts: later, before: [], after: transferMovement(old), today: TODAY, now: new Date(`${TODAY}T12:00:00Z`), answer: {} }).outcomes;
    expect(message(old, outcomes)).toBe("Przelano 500,00 zł: Konto główne → Revolut");
  });
});
