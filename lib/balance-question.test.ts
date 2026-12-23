import { describe, expect, it } from "vitest";

import type { AccountWithBalance } from "@/lib/accounts";
import {
  entryMovement,
  parseBalanceAnswer,
  settle,
  transferMovement,
  type BalanceAnswer,
  type Movement,
} from "@/lib/balance-question";
import { shiftDay } from "@/lib/budget";
import { unchangedNote } from "@/lib/entry-message";

const MAIN = "33333333-3333-4333-8333-333333333333";
const CARD = "44444444-4444-4444-8444-444444444444";
/** Dzień, w którym ustawiono saldo głównego konta. */
const SET = "2026-12-20";
const TODAY = "2026-12-23";

const account = (id: string, balance: number, opening_date = SET): AccountWithBalance => ({
  id,
  name: id === MAIN ? "Konto główne" : "Revolut",
  kind: "bank",
  icon: null,
  color: null,
  is_main: id === MAIN,
  is_hidden: false,
  opening_date,
  balance,
});
const accounts = [account(MAIN, 495_000), account(CARD, 10_000, "2026-12-01")];
const expense = (date: string, amount: number, account_id: string | null = null) =>
  entryMovement({ date, amount, account_id }, "wydatek");
const run = (before: Movement | null, after: Movement | null, answer: BalanceAnswer = {}) =>
  settle({ accounts, before, after, today: TODAY, answer });
const offered = (before: Movement | null, after: Movement | null) =>
  run(before, after).open.map(({ kept, changed }) => [kept, changed]);
const balances = (before: Movement | null, after: Movement | null, answer?: BalanceAnswer) =>
  run(before, after, answer).outcomes.map(({ balance }) => balance);

describe("kiedy trzeba zapytać", () => {
  it("tylko o dzień, w którym ustawiono saldo", () => {
    expect(offered(null, expense(SET, 14.5))).toEqual([[495_000, 493_550]]);
    expect(offered(null, expense("2026-12-19", 14.5))).toEqual([]);
    expect(offered(null, expense("2026-12-21", 14.5))).toEqual([]);
    expect(offered(null, expense("2026-12-24", 14.5))).toEqual([]);
  });

  it("bez pytania: starszy wpis nie rusza salda, późniejszy zawsze, przyszły jeszcze nie", () => {
    expect(balances(null, expense("2026-12-19", 14.5))).toEqual([495_000]);
    expect(balances(null, expense("2026-12-21", 14.5))).toEqual([493_550]);
    expect(balances(null, expense("2026-12-24", 14.5))).toEqual([495_000]);
  });

  it("przy usuwaniu i zmianie kwoty podaje oba możliwe salda", () => {
    expect(offered(expense(SET, 14.5), null)).toEqual([[495_000, 496_450]]);
    expect(offered(expense(SET, 14), expense(SET, 16))).toEqual([[495_000, 494_800]]);
    // Sam opis albo kategoria nic nie zmienia, więc nie ma o co pytać.
    expect(offered(expense(SET, 14), expense(SET, 14))).toEqual([]);
  });

  it("przy zmianie daty z tego dnia i na ten dzień", () => {
    expect(offered(expense(SET, 14), expense("2026-12-21", 14))).toEqual([[493_600, 495_000]]);
    expect(offered(expense("2026-12-21", 14), expense(SET, 14))).toEqual([[496_400, 495_000]]);
    expect(offered(expense("2026-12-19", 14), expense(SET, 14))).toEqual([[495_000, 493_600]]);
  });

  it("wpis bez kategorii nie zmienia salda", () => {
    expect(entryMovement({ date: SET, amount: 5, account_id: null }, undefined)).toBeNull();
    expect(run(null, null).outcomes).toEqual([]);
  });
});

describe("odpowiedź", () => {
  it("„wcześniej” przesuwa saldo początkowe, „później” nie", () => {
    const kept = run(null, expense(SET, 14.5), { [MAIN]: "kept" });
    expect([kept.open, kept.corrections.map((c) => c.amount), kept.outcomes[0].balance]).toEqual([[], [1_450], 495_000]);
    const changed = run(null, expense(SET, 14.5), { [MAIN]: "changed" });
    expect([changed.open, changed.corrections, changed.outcomes[0].balance]).toEqual([[], [], 493_550]);
  });

  it("transfer pyta osobno o każde konto, którego to dotyczy", () => {
    const both = [account(MAIN, 495_000), account(CARD, 10_000)];
    const move = transferMovement({ from: MAIN, to: CARD, amount: 300, fee: 2.5, date: SET });
    const ask = (answer: BalanceAnswer) => settle({ accounts: both, before: null, after: move, today: TODAY, answer });
    expect(ask({}).open.map(({ account: name, kept, changed }) => [name, kept, changed])).toEqual([
      ["Konto główne", 495_000, 464_750],
      ["Revolut", 10_000, 40_000],
    ]);
    // Bez odpowiedzi o drugie konto pytanie wraca tylko o nie.
    expect(ask({ [MAIN]: "kept" }).open.map(({ account: name }) => name)).toEqual(["Revolut"]);
    const settled = ask({ [MAIN]: "kept", [CARD]: "changed" });
    expect([settled.open, settled.outcomes.map(({ balance }) => balance)]).toEqual([[], [495_000, 40_000]]);
    // Revolut ustawiono wcześniej, więc tylko główne jest niepewne.
    expect(offered(null, move)).toHaveLength(1);
  });

  it("przyjmuje tylko znane wartości i prawdziwe id", () => {
    expect(parseBalanceAnswer({ [MAIN]: "kept", [CARD]: "tak", x: "kept" })).toEqual({ [MAIN]: "kept" });
    expect([null, "kept", 5].map(parseBalanceAnswer)).toEqual([{}, {}, {}]);
  });
});

describe("symulacja", () => {
  // Zwykły generator z ziarnem, żeby błąd dało się powtórzyć.
  const random = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };

  interface Real {
    date: string;
    amount: number;
    type: "wydatek" | "przychod";
    /** Prawda, której aplikacja nie zna: czy w dniu ustawienia salda było to już po nim. */
    later: boolean;
  }
  const movement = (e: Real | null) =>
    e && entryMovement({ date: e.date, amount: e.amount, account_id: null }, e.type);
  // Ile wpis zmienił prawdziwy stan konta od chwili ustawienia salda.
  const reality = (e: Real | null) =>
    !e || e.date > TODAY || e.date < SET || (e.date === SET && !e.later) ? 0 : movement(e)!.changes[0].amount;

  it("saldo zgadza się z prawdziwym po każdym dodaniu, zmianie i usunięciu", () => {
    let questions = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const next = random(seed);
      const pick = (n: number) => Math.floor(next() * n);
      const entry = (): Real => ({
        date: shiftDay(SET, pick(6) - 1),
        amount: (1 + pick(20_000)) / 100,
        type: pick(4) === 0 ? "przychod" : "wydatek",
        later: pick(2) === 0,
      });
      const entries: Real[] = [];
      let truth = 495_000;
      let app = 495_000;

      for (let step = 0; step < 60; step++) {
        const at = pick(entries.length + 1);
        const before = entries[at] ?? null;
        const after = before && pick(3) === 0 ? null : entry();
        // Poprawka tego samego zakupu nie zmienia tego, o której był.
        if (after?.date === SET && before?.date === SET) after.later = before.later;
        truth += reality(after) - reality(before);

        const attempt = (answer: BalanceAnswer) =>
          settle({
            accounts: [account(MAIN, app)],
            before: movement(before),
            after: movement(after),
            today: TODAY,
            answer,
          });
        let result = attempt({});
        if (result.open.length > 0) {
          questions++;
          const [{ kept, changed }] = result.open;
          expect([kept, changed]).toContain(truth);
          result = attempt({ [MAIN]: kept === truth ? "kept" : "changed" });
        }
        // Baza sama dolicza wpisy od dnia ustawienia salda; poprawka przesuwa początek.
        const counted = (m: Movement | null) => (m && m.date >= SET && m.date <= TODAY ? m.changes[0].amount : 0);
        app += counted(movement(after)) - counted(movement(before)) + (result.corrections[0]?.amount ?? 0);
        expect(app).toBe(truth);
        if (after) entries[at] = after;
        else entries.splice(at, 1);
      }
    }
    // Pytanie jest wyjątkiem, a nie przy każdym zapisie.
    expect(questions).toBeGreaterThan(100);
    expect(questions).toBeLessThan(40 * 60 * 0.45);
  });
});

describe("unchangedNote", () => {
  const note = (before: Movement | null, after: Movement | null) =>
    unchangedNote(run(before, after).outcomes, { before, after }, TODAY);
  const text = "Saldo konta Konto główne bez zmian: ustawiono je 20 grudnia, a to było wcześniej.";
  const old = expense("2026-12-19", 5);

  it("tłumaczy, czemu saldo stoi przy starszym wpisie: nowym, zmienionym i usuniętym", () => {
    expect([note(null, old), note(old, expense("2026-12-18", 9)), note(old, null)]).toEqual([text, text, text]);
  });

  it("milczy, gdy saldo się zmienia albo poprawiono sam opis", () => {
    expect([note(null, expense(SET, 5)), note(null, expense(TODAY, 5)), note(old, expense(TODAY, 9)), note(old, old)]).toEqual([null, null, null, null]);
  });
});
