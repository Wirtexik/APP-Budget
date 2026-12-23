import { describe, expect, it } from "vitest";

import type { AccountWithBalance } from "@/lib/accounts";
import {
  arrivalDate,
  entryMovement,
  parseBalanceAnswer,
  refundMovement,
  settingHour,
  settingLabel,
  settle,
  transferMovement,
  type BalanceAnswer,
  type BalanceChange,
  type Movement,
} from "@/lib/balance-question";
import { shiftDay } from "@/lib/budget";
import { unchangedNote } from "@/lib/entry-message";

const MAIN = "33333333-3333-4333-8333-333333333333";
const CARD = "44444444-4444-4444-8444-444444444444";
/** Dzień, w którym ustawiono saldo głównego konta. */
const SET = "2026-12-20";
const TODAY = "2026-12-23";
const NOW = new Date(`${TODAY}T18:00:00Z`);

const account = (id: string, balance: number, opening_date = SET): AccountWithBalance => ({
  id,
  name: id === MAIN ? "Konto główne" : "Revolut",
  kind: "bank",
  icon: null,
  color: null,
  is_main: id === MAIN,
  is_hidden: false,
  opening_date,
  // Saldo sprzed migracji 20261223220000; konta z chwilą są w drugiej części pliku.
  opening_at: null,
  opening_complete: false,
  balance,
});
const accounts = [account(MAIN, 495_000), account(CARD, 10_000, "2026-12-01")];
const expense = (date: string, amount: number, account_id: string | null = null) =>
  entryMovement({ date, amount, refunded: 0, account_id }, "wydatek");
const run = (before: Movement, after: Movement, answer: BalanceAnswer = {}) =>
  settle({ accounts, before, after, today: TODAY, now: NOW, answer });
const offered = (before: Movement, after: Movement) =>
  run(before, after).open.map(({ kept, changed }) => [kept, changed]);
const balances = (before: Movement, after: Movement, answer?: BalanceAnswer) =>
  run(before, after, answer).outcomes.map(({ balance }) => balance);

describe("saldo sprzed ukrytej chwili: kiedy trzeba zapytać", () => {
  it("tylko o dzień, w którym ustawiono saldo", () => {
    expect(offered([], expense(SET, 14.5))).toEqual([[495_000, 493_550]]);
    expect(offered([], expense("2026-12-19", 14.5))).toEqual([]);
    expect(offered([], expense("2026-12-21", 14.5))).toEqual([]);
    expect(offered([], expense("2026-12-24", 14.5))).toEqual([]);
  });

  it("bez pytania: starszy wpis nie rusza salda, późniejszy zawsze, przyszły jeszcze nie", () => {
    expect(balances([], expense("2026-12-19", 14.5))).toEqual([495_000]);
    expect(balances([], expense("2026-12-21", 14.5))).toEqual([493_550]);
    expect(balances([], expense("2026-12-24", 14.5))).toEqual([495_000]);
  });

  it("przy usuwaniu i zmianie kwoty podaje oba możliwe salda", () => {
    expect(offered(expense(SET, 14.5), [])).toEqual([[495_000, 496_450]]);
    expect(offered(expense(SET, 14), expense(SET, 16))).toEqual([[495_000, 494_800]]);
    // Sam opis albo kategoria nic nie zmienia, więc nie ma o co pytać.
    expect(offered(expense(SET, 14), expense(SET, 14))).toEqual([]);
  });

  it("przy zmianie daty z tego dnia i na ten dzień", () => {
    expect(offered(expense(SET, 14), expense("2026-12-21", 14))).toEqual([[493_600, 495_000]]);
    expect(offered(expense("2026-12-21", 14), expense(SET, 14))).toEqual([[496_400, 495_000]]);
    expect(offered(expense("2026-12-19", 14), expense(SET, 14))).toEqual([[495_000, 493_600]]);
  });

  it("odłożenie na cel na tym samym koncie nie rusza salda ani o nic nie pyta", () => {
    const stay = transferMovement({ from: MAIN, to: MAIN, amount: 300, fee: null, date: SET });
    expect(stay).toEqual([]);
    // Zmiana na to samo konto cofa wcześniejszy transfer.
    const move = transferMovement({ from: CARD, to: MAIN, amount: 300, fee: null, date: "2026-12-21" });
    expect(balances(move, stay)).toEqual([465_000, 40_000]);
  });

  it("wpis bez kategorii nie zmienia salda", () => {
    expect(entryMovement({ date: SET, amount: 5, refunded: 0, account_id: null }, undefined)).toEqual([]);
    expect(run([], []).outcomes).toEqual([]);
  });
});

describe("wydatek ze zwrotem", () => {
  const refund = (date: string, amount: number, account_id = MAIN) => refundMovement({ date, amount, account_id });
  /** Zapłacono 100 zł, wróciło 40 zł. */
  const dinner = (date: string) => entryMovement({ date, amount: 60, refunded: 40, account_id: null }, "wydatek");

  it("z konta zeszła cała zapłacona kwota, a zwrot wpływa osobno", () => {
    expect(balances([], dinner("2026-12-21"))).toEqual([485_000]);
    expect(balances([], refund("2026-12-22", 40, CARD))).toEqual([14_000]);
  });

  it("usunięcie wydatku cofa też zwrot, każdy ze swoją datą i kontem", () => {
    // Kolacja sprzed ustawienia salda już go nie zmienia, ale zwrot przyszedł po nim.
    expect(balances([...dinner("2026-12-19"), ...refund("2026-12-22", 40)], [])).toEqual([491_000]);
    expect(balances([...dinner("2026-12-21"), ...refund("2026-12-22", 40, CARD)], [])).toEqual([505_000, 6_000]);
    // Kwoty mogą się znieść, a saldo i tak się zmienia.
    expect(balances([...expense("2026-12-19", 40), ...refund("2026-12-22", 40)], [])).toEqual([491_000]);
  });

  it("pyta tylko o to, co przypada na dzień ustawienia salda", () => {
    expect(offered([...dinner(SET), ...refund("2026-12-22", 40)], [])).toEqual([[491_000, 501_000]]);
  });
});

describe("odpowiedź", () => {
  it("„wcześniej” przesuwa saldo początkowe, „później” nie", () => {
    const kept = run([], expense(SET, 14.5), { [MAIN]: "kept" });
    expect([kept.open, kept.corrections.map((c) => c.amount), kept.outcomes[0].balance]).toEqual([[], [1_450], 495_000]);
    const changed = run([], expense(SET, 14.5), { [MAIN]: "changed" });
    expect([changed.open, changed.corrections, changed.outcomes[0].balance]).toEqual([[], [], 493_550]);
  });

  it("transfer pyta osobno o każde konto, którego to dotyczy", () => {
    const both = [account(MAIN, 495_000), account(CARD, 10_000)];
    const move = transferMovement({ from: MAIN, to: CARD, amount: 300, fee: 2.5, date: SET });
    const ask = (answer: BalanceAnswer) => settle({ accounts: both, before: [], after: move, today: TODAY, now: NOW, answer });
    expect(ask({}).open.map(({ account: name, kept, changed }) => [name, kept, changed])).toEqual([
      ["Konto główne", 495_000, 464_750],
      ["Revolut", 10_000, 40_000],
    ]);
    // Bez odpowiedzi o drugie konto pytanie wraca tylko o nie.
    expect(ask({ [MAIN]: "kept" }).open.map(({ account: name }) => name)).toEqual(["Revolut"]);
    const settled = ask({ [MAIN]: "kept", [CARD]: "changed" });
    expect([settled.open, settled.outcomes.map(({ balance }) => balance)]).toEqual([[], [495_000, 40_000]]);
    // Revolut ustawiono wcześniej, więc tylko główne jest niepewne.
    expect(offered([], move)).toHaveLength(1);
  });

  it("przyjmuje tylko znane wartości i prawdziwe id", () => {
    expect(parseBalanceAnswer({ [MAIN]: "kept", [CARD]: "tak", x: "kept" })).toEqual({ [MAIN]: "kept" });
    expect([null, "kept", 5].map(parseBalanceAnswer)).toEqual([{}, {}, {}]);
  });
});

describe("symulacja salda sprzed ukrytej chwili", () => {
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
    e ? entryMovement({ date: e.date, amount: e.amount, refunded: 0, account_id: null }, e.type) : [];
  // Ile wpis zmienił prawdziwy stan konta od chwili ustawienia salda.
  const reality = (e: Real | null) =>
    !e || e.date > TODAY || e.date < SET || (e.date === SET && !e.later) ? 0 : movement(e)[0].amount;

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
            now: NOW,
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
        const counted = (m: Movement) =>
          m.reduce((sum, { date, amount }) => (date >= SET && date <= TODAY ? sum + amount : sum), 0);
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

describe("przyjęcie przelewu od znajomego", () => {
  // Wszystkie układy: wysłany i doszedł w różne dni, saldo ustawione przed tym, w trakcie
  // albo po tym. Aplikacja zna tylko dzień wysłania i dzień ustawienia salda.
  const DAYS = Array.from({ length: 6 }, (_, i) => shiftDay(TODAY, i - 5));
  const cases = DAYS.flatMap((sent) =>
    DAYS.filter((arrived) => arrived >= sent).flatMap((arrived) =>
      DAYS.flatMap((set) => [true, false].map((afterSetting) => ({ sent, arrived, set, afterSetting })))
    )
  );
  const accept = (sent: string, set: string, answer: BalanceAnswer) => {
    const main = account(MAIN, 100_000, set);
    const date = arrivalDate(sent, main, answer);
    const after = refundMovement({ account_id: MAIN, amount: 50, date });
    return { date, ...settle({ accounts: [main], before: [], after, today: TODAY, now: NOW, answer }) };
  };

  it("saldo zgadza się z prawdziwym, a pytanie pada tylko wtedy, gdy trzeba", () => {
    for (const { sent, arrived, set, afterSetting } of cases) {
      const later = arrived === set ? afterSetting : arrived > set;
      const truth = later ? 105_000 : 100_000;
      let result = accept(sent, set, {});
      // Przelew sprzed ponad czterech dni doszedł na pewno, więc nie ma o co pytać.
      const surely = sent < shiftDay(set, -4);
      expect(result.open.length > 0).toBe(set >= sent && !surely);
      if (surely && later) continue;
      if (result.open.length > 0) {
        const [{ kept, changed }] = result.open;
        expect([kept, changed]).toEqual([100_000, 105_000]);
        result = accept(sent, set, { [MAIN]: later ? "changed" : "kept" });
      }
      expect(result.outcomes[0].balance).toBe(truth);
      // To samo policzy potem baza: wpis od dnia ustawienia salda i poprawka początku.
      const counted = result.date >= set ? 5_000 : 0;
      expect(100_000 + counted + (result.corrections[0]?.amount ?? 0)).toBe(truth);
    }
  });

  it("zostaje przy dniu wysłania, chyba że pieniądze doszły po późniejszym ustawieniu salda", () => {
    const main = account(MAIN, 0, "2026-12-21");
    expect(arrivalDate("2026-12-22", main, {})).toBe("2026-12-22");
    expect(arrivalDate("2026-12-18", main, { [MAIN]: "kept" })).toBe("2026-12-18");
    expect(arrivalDate("2026-12-18", main, { [MAIN]: "changed" })).toBe("2026-12-21");
  });
});

describe("unchangedNote", () => {
  const note = (before: Movement, after: Movement) =>
    unchangedNote(run(before, after).outcomes, { before, after }, TODAY);
  const text = "Saldo konta Konto główne bez zmian: ustawiono je 20 grudnia, a to było wcześniej.";
  const old = expense("2026-12-19", 5);

  it("tłumaczy, czemu saldo stoi przy starszym wpisie: nowym, zmienionym i usuniętym", () => {
    expect([note([], old), note(old, expense("2026-12-18", 9)), note(old, [])]).toEqual([text, text, text]);
  });

  it("milczy, gdy saldo się zmienia albo poprawiono sam opis", () => {
    expect([note([], expense(SET, 5)), note([], expense(TODAY, 5)), note(old, expense(TODAY, 9)), note(old, old)]).toEqual([null, null, null, null]);
  });
});

describe("saldo co do chwili", () => {
  /** Podane 20 grudnia o 18:40 czasu polskiego. */
  const AT = "2026-12-20T17:40:00.123456+00:00";
  const BEFORE = "2026-12-20T09:00:00.5+00:00";
  const LATER = "2026-12-21T08:00:00+00:00";
  const exact = (patch: Partial<AccountWithBalance> = {}): AccountWithBalance => ({
    ...account(MAIN, 100_000),
    opening_at: AT,
    ...patch,
  });
  const at = (date: string, amount: number, moment: string | null = null, accountId: string | null = null): BalanceChange => ({
    accountId,
    amount,
    date,
    moment,
  });
  const save = (before: Movement, after: Movement, answer: BalanceAnswer = {}, accounts = [exact()], arriving = false) =>
    settle({ accounts, before, after, today: TODAY, now: NOW, answer, arriving });
  const summary = ({ open, outcomes, moments, corrections }: ReturnType<typeof save>) => ({
    asks: open.length,
    balance: outcomes[0].balance,
    moments,
    corrections: corrections.length,
  });

  it("zapisane przed podaniem salda nie zmienia go po poprawce ani usunięciu, i to bez pytania", () => {
    const old = [at(SET, -1_450, BEFORE)];
    for (const after of [[], [at(SET, -9_900)]]) {
      expect(summary(save(old, after))).toMatchObject({ asks: 0, balance: 100_000, corrections: 0 });
    }
    expect(save(old, [at(SET, -9_900)]).moments).toEqual([undefined]);
  });

  it("zapisane później zmienia je o tyle, ile naprawdę doszło", () => {
    const own = [at(SET, -1_450, LATER)];
    expect(summary(save(own, []))).toMatchObject({ asks: 0, balance: 101_450 });
    expect(summary(save(own, [at(SET, -2_000)]))).toMatchObject({ asks: 0, balance: 99_450, moments: [undefined] });
  });

  it("o nowy wpis z tego dnia pyta raz i zapisuje odpowiedź jako chwilę", () => {
    const [choice] = save([], [at(SET, -1_450)]).open;
    expect(choice).toMatchObject({ since: "20 grudnia o 18:40", hour: "18:40", kept: 100_000, changed: 98_550 });
    expect(summary(save([], [at(SET, -1_450)], { [MAIN]: "kept" }))).toEqual({ asks: 0, balance: 100_000, moments: [AT], corrections: 0 });
    expect(summary(save([], [at(SET, -1_450)], { [MAIN]: "changed" }))).toEqual({ asks: 0, balance: 98_550, moments: [NOW.toISOString()], corrections: 0 });
  });

  it("nie pyta, gdy wszystko z tego dnia było wpisane, ani o inne dni", () => {
    const complete = [exact({ opening_complete: true })];
    expect(summary(save([], [at(SET, -1_450)], {}, complete))).toMatchObject({ asks: 0, balance: 98_550, moments: [NOW.toISOString()] });
    expect(["2026-12-19", "2026-12-21", "2026-12-24"].map((day) => summary(save([], [at(day, -1_450)])))).toEqual([
      { asks: 0, balance: 100_000, moments: [undefined], corrections: 0 },
      { asks: 0, balance: 98_550, moments: [undefined], corrections: 0 },
      { asks: 0, balance: 100_000, moments: [undefined], corrections: 0 },
    ]);
  });

  it("przeniesienie na ten dzień albo na to konto to dla salda nowy wpis", () => {
    expect(save([at("2026-12-22", -1_450, LATER)], [at(SET, -1_450)]).open).toHaveLength(1);
    const card = { ...account(CARD, 5_000, "2026-12-01"), opening_at: "2026-12-01T10:00:00+00:00" };
    const moved = save([at(SET, -1_450, LATER, CARD)], [at(SET, -1_450, null, MAIN)], {}, [exact(), card]);
    expect(moved.open.map(({ accountId }) => accountId)).toEqual([MAIN]);
    expect(moved.outcomes.map(({ balance }) => balance)).toEqual([98_550, 6_450]);
  });

  it("zapisane przed podaniem salda jest w nim także po poprawce dnia albo konta", () => {
    const card = { ...account(CARD, 5_000, "2026-12-01"), opening_at: "2026-12-01T10:00:00+00:00" };
    for (const opening_complete of [true, false]) {
      const both = [exact({ opening_complete }), card];
      // Zły dzień poprawiony dopiero po wyrównaniu, także we wpisie dodanym z wyprzedzeniem.
      for (const [day, recorded] of [["2026-12-19", BEFORE], ["2026-12-18", "2026-12-10T08:00:00+00:00"]]) {
        const moved = save([at(day, -1_450, recorded)], [at(SET, -1_450)], {}, both);
        expect(summary(moved)).toEqual({ asks: 0, balance: 100_000, moments: [undefined], corrections: 0 });
      }
      const other = save([at(SET, -1_450, BEFORE, CARD)], [at(SET, -1_450, null, MAIN)], {}, both);
      expect([other.open, other.outcomes.map(({ balance }) => balance), other.moments]).toEqual([[], [100_000, 6_450], [undefined]]);
    }
  });

  it("plan na później i saldo podane na wcześniejszy dzień to dalej nowy wpis tego dnia", () => {
    // Zaplanowane na 22 grudnia wykonało się już 20 grudnia: nie wiadomo, czy przed 18:40.
    expect(save([at("2026-12-22", -1_450, BEFORE)], [at(SET, -1_450)]).open).toHaveLength(1);
    const card = { ...account(CARD, 5_000, "2026-12-01"), opening_at: "2026-12-01T10:00:00+00:00" };
    const planned = save([at(SET, -1_450, "2026-12-10T08:00:00+00:00", CARD)], [at(SET, -1_450, null, MAIN)], {}, [exact(), card]);
    expect(planned.open.map(({ accountId }) => accountId)).toEqual([MAIN]);
    // Konto założone 23 grudnia ze stanem z rana 20 grudnia: wpis z tego dnia ma się liczyć.
    const morning = exact({ opening_at: `${TODAY}T09:00:00+00:00`, opening_complete: true });
    const joined = save([at(SET, -1_450, BEFORE, CARD)], [at(SET, -1_450, null, MAIN)], {}, [morning, card]);
    expect([joined.open, joined.outcomes[0].balance, joined.moments]).toEqual([[], 98_550, [NOW.toISOString()]]);
  });

  it("transfer pyta o każde konto osobno i pamięta obie odpowiedzi", () => {
    const card = { ...account(CARD, 5_000), opening_at: "2026-12-20T09:15:00+00:00" };
    const move = transferMovement({ from: MAIN, to: CARD, amount: 300, fee: null, date: SET });
    const both = [exact(), card];
    expect(save([], move, {}, both).open.map(({ hour }) => hour)).toEqual(["18:40", "10:15"]);
    const saved = save([], move, { [MAIN]: "kept", [CARD]: "changed" }, both);
    expect([saved.outcomes.map(({ balance }) => balance), saved.moments]).toEqual([[100_000, 35_000], [AT, NOW.toISOString()]]);
    // Poprawka kwoty zostaje przy tamtych odpowiedziach.
    const again = transferMovement({ from: MAIN, to: CARD, amount: 400, fee: null, date: SET });
    const stored = transferMovement({ from: MAIN, to: CARD, amount: 300, fee: null, date: SET, fromMoment: AT, toMoment: LATER });
    const fixed = save(stored, again, {}, [exact(), { ...card, balance: 35_000 }]);
    expect([fixed.open, fixed.outcomes.map(({ balance }) => balance), fixed.moments]).toEqual([[], [100_000, 45_000], [undefined, undefined]]);
  });

  it("o przelew od znajomego pyta także wtedy, gdy reszta była wpisana", () => {
    const complete = [exact({ opening_complete: true })];
    expect(save([], [at(SET, 5_000)], {}, complete, true).open).toHaveLength(1);
    expect(save([], [at("2026-12-21", 5_000)], {}, complete, true).open).toHaveLength(0);
  });

  it("rozróżnia chwile z tej samej milisekundy i nie wierzy spóźnionemu zegarowi", () => {
    const own = (moment: string) => summary(save([at(SET, -1_000, moment)], [])).balance;
    expect([own(AT), own("2026-12-20T17:40:00.123+00:00"), own("2026-12-20T17:40:00.1239+00:00")]).toEqual([100_000, 100_000, 101_000]);
    const early = settle({ accounts: [exact({ opening_complete: true })], before: [], after: [at(SET, -1)], today: TODAY, now: new Date("2026-12-20T17:39:00Z"), answer: {} });
    expect(Date.parse(early.moments[0]!)).toBeGreaterThan(Date.parse(AT));
  });

  it("podaje godzinę po polsku, zimą i latem, a bez niej sam dzień", () => {
    expect(settingLabel({ opening_date: TODAY, opening_at: `${TODAY}T17:40:00Z` }, TODAY)).toBe("dziś o 18:40");
    expect(settingHour({ opening_date: "2026-07-01", opening_at: "2026-07-01T17:40:00Z" })).toBe("19:40");
    // Konto założone z saldem na wcześniejszy dzień i saldo sprzed tej zmiany.
    expect(settingLabel({ opening_date: SET, opening_at: `${TODAY}T17:40:00Z` }, TODAY)).toBe("20 grudnia");
    expect(settingLabel({ opening_date: SET, opening_at: null }, TODAY)).toBe("20 grudnia");
  });

  it("tłumaczy, czemu saldo stoi, z godziną", () => {
    const old = [at(SET, -1_450, BEFORE)];
    const { outcomes } = save(old, []);
    expect(unchangedNote(outcomes, { before: old, after: [] }, TODAY)).toBe("Saldo konta Konto główne bez zmian: ustawiono je 20 grudnia o 18:40, a to było wcześniej.");
  });
});

describe("symulacja prawdziwego używania", () => {
  const HOUR = 3_600_000;
  const START = Date.parse("2026-01-04T23:00:00Z");
  const dayOf = (t: number) => new Date(t + HOUR).toISOString().slice(0, 10);
  const iso = (t: number) => new Date(t).toISOString();

  interface Purchase {
    /** Prawdziwa chwila i kwota; aplikacja zna tylko dzień. */
    at: number;
    amount: number;
    saved: { date: string; amount: number; created: string; moment: string | null } | null;
  }

  function live(seed: number, habit: { weekly: boolean; alignFirst: boolean }) {
    let state = seed * 7_919;
    const next = () => (state = (state * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
    const pick = (n: number) => Math.floor(next() * n);

    const purchases = Array.from({ length: 12 * 14 }, (): Purchase => ({
      at: START + pick(12 * 7 * 24 * 60) * 60_000,
      amount: (pick(8) === 0 ? 1 : -1) * (1 + pick(20_000)),
      saved: null,
    })).sort((a, b) => a.at - b.at);
    /** Pomyłkowo wpisane drugi raz. */
    const doubles: NonNullable<Purchase["saved"]>[] = [];
    let questions = 0;
    let comparisons = 0;

    const bank = (t: number) => purchases.reduce((sum, p) => (p.at <= t ? sum + p.amount : sum), 100_000);
    // Saldo podane pierwszego dnia o 9:00 ma już w sobie poranne zakupy.
    let setting = { B: bank(START + 9 * HOUR), at: START + 9 * HOUR, complete: false };
    // Ta sama zasada co `account_balances` w bazie.
    const app = (today: string) =>
      [...purchases.flatMap((p) => p.saved ?? []), ...doubles].reduce((sum, { date, amount, created, moment }) => {
        const set = dayOf(setting.at);
        const counts = date <= today && (date > set || (date === set && Date.parse(moment ?? created) > setting.at));
        return counts ? sum + amount : sum;
      }, setting.B);

    function save(t: number, was: Purchase["saved"], will: { date: string; amount: number } | null, truth: number) {
      const today = dayOf(t);
      const change = (s: { date: string; amount: number }, moment: string | null): BalanceChange => ({ accountId: null, date: s.date, amount: s.amount, moment });
      const attempt = (answer: BalanceAnswer) =>
        settle({
          accounts: [{ ...account(MAIN, app(today), dayOf(setting.at)), opening_at: iso(setting.at), opening_complete: setting.complete }],
          before: was ? [change(was, was.moment ?? was.created)] : [],
          after: will ? [change(will, null)] : [],
          today,
          now: new Date(t),
          answer,
        });
      let result = attempt({});
      if (result.open.length > 0) {
        questions++;
        result = attempt({ [MAIN]: truth <= setting.at ? "kept" : "changed" });
      }
      const [moment] = result.moments;
      const stored = will && { ...will, created: was?.created ?? iso(t), moment: moment ?? was?.moment ?? null };
      return { stored, predicted: result.outcomes[0].balance };
    }

    for (let week = 0; week < 12; week++) {
      // Siadamy w ostatni dzień tygodnia o losowej porze; reszta dnia trafi do następnego.
      let clock = START + (week * 7 * 24 + 6 * 24 + 10 + pick(12)) * HOUR;
      const align = (complete: boolean) => {
        clock += 60_000;
        setting = { B: bank(clock), at: clock, complete };
      };
      const aligning = pick(2) === 0;
      if (aligning && habit.alignFirst) align(false);
      const late: ((now: number) => void)[] = [];

      for (const purchase of purchases) {
        if (purchase.at > clock || purchase.saved) continue;
        const t = habit.weekly ? (clock += 20_000) : purchase.at + 60_000;
        const right = { date: dayOf(purchase.at), amount: purchase.amount };
        // Co piąty wpis z pomyłką: zła kwota, zły dzień albo drugi raz to samo.
        const slip = pick(15);
        const typed = slip === 0 ? { ...right, amount: right.amount - 1_000 } : slip === 1 ? { ...right, date: dayOf(purchase.at - 24 * HOUR) } : right;
        const first = save(t, null, typed, purchase.at);
        purchase.saved = first.stored;
        expect(app(dayOf(t))).toBe(first.predicted);
        if (slip === 2) {
          const twice = save(t, null, right, purchase.at);
          doubles.push(twice.stored!);
          const undone = save(t + 5_000, doubles[0], null, purchase.at);
          doubles.pop();
          expect(app(dayOf(t))).toBe(undone.predicted);
        }
        if (typed !== right) {
          const fix = (now: number) => {
            const fixed = save(now, purchase.saved, right, purchase.at);
            purchase.saved = fixed.stored;
            expect(app(dayOf(now))).toBe(fixed.predicted);
          };
          // Zły dzień widać czasem dopiero po wyrównaniu salda, np. w Kalendarzu.
          if (slip === 1 && pick(2) === 0) late.push(fix);
          else fix(t + 5_000);
        }
      }
      if (aligning && !habit.alignFirst) align(true);
      late.forEach((fix) => fix((clock += 20_000)));
      // Porównanie ma sens, gdy wpisane jest wszystko, co już się wydarzyło.
      if (purchases.every((p) => p.saved || p.at > clock)) {
        comparisons++;
        expect(app(dayOf(clock))).toBe(bank(clock));
      }
    }
    return { questions, comparisons };
  }
  const total = (habit: Parameters<typeof live>[1]) =>
    Array.from({ length: 30 }, (_, i) => live(i + 1, habit)).reduce(
      (sum, run) => ({ questions: sum.questions + run.questions, comparisons: sum.comparisons + run.comparisons }),
      { questions: 0, comparisons: 0 }
    );

  it("saldo zgadza się z bankiem, a przy uzupełnianiu raz w tygodniu prawie nie ma pytań", () => {
    const weekly = total({ weekly: true, alignFirst: false });
    expect(weekly.comparisons).toBeGreaterThan(300);
    // 30 osób po 12 tygodni: tylko pierwszy dzień nowego konta bywa niepewny.
    expect(weekly.questions).toBeLessThan(100);
  });

  it("także wtedy, gdy saldo podaje się przed wpisaniem albo wpisuje na bieżąco", () => {
    expect(total({ weekly: true, alignFirst: true }).comparisons).toBeGreaterThan(300);
    expect(total({ weekly: false, alignFirst: false }).comparisons).toBeGreaterThan(300);
  });
});
