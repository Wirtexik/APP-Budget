import { describe, expect, it } from "vitest";

import type { AccountWithBalance } from "@/lib/accounts";
import type { BalanceAnswer } from "@/lib/balance-question";
import { fromGrosze, paidAmount, type Category, type Entry } from "@/lib/budget";
import {
  dayMoveError,
  movedMessage,
  moveBack,
  moveTo,
  parseDayMove,
  planDayMove,
  type DayMove,
  type DayPatch,
} from "@/lib/day-move";

const TODAY = "2026-12-23";
const NOW = new Date(`${TODAY}T19:00:00Z`);
const [A, B] = ["3f2504e0-4f89-41d3-9a0c-0305e82c3301", "3f2504e0-4f89-41d3-9a0c-0305e82c3302"];
const categories: Category[] = [
  { id: "food", name: "Jedzenie", type: "wydatek" },
  { id: "pay", name: "Wynagrodzenie", type: "przychod" },
  { id: "broke", name: "Ze skarbonki", type: "przychod" },
];
const categoryById = new Map(categories.map((c) => [c.id, c]));

const entry = (id: string, patch: Partial<Entry> = {}): Entry => ({
  id,
  amount: 14.5,
  date: TODAY,
  description: "Kawa",
  category_id: "food",
  created_at: `${TODAY}T10:00:00+00:00`,
  recurring_rule_id: null,
  account_id: null,
  transfer_id: null,
  friend_transfer_id: null,
  refunded: 0,
  moment: null,
  ...patch,
});

describe("dane z przeglądarki", () => {
  const good: DayMove = { ids: [A, B], from: TODAY, to: "2026-12-24", moments: null };

  it("przechodzi przeniesienie i jego cofnięcie", () => {
    expect(parseDayMove(good)).toEqual(good);
    const back = { ...good, moments: [null, `${TODAY}T17:40:00.123456+00:00`] };
    expect(parseDayMove(back)).toEqual(back);
  });

  it("nie przechodzi nic innego", () => {
    const bad: unknown[] = [
      null,
      "tekst",
      {},
      { ...good, ids: [] },
      { ...good, ids: ["1"] },
      { ...good, ids: [A, A] },
      { ...good, ids: Array.from({ length: 101 }, (_, i) => A.slice(0, -3) + String(i + 100)) },
      { ...good, to: TODAY },
      { ...good, to: "2026-02-30" },
      { ...good, from: 5 },
      { ...good, moments: undefined },
      { ...good, moments: [null] },
      { ...good, moments: [null, "now"] },
      { ...good, moments: [null, "infinity"] },
      { ...good, moments: [null, "2026-13-45T10:00:00Z"] },
      { ...good, moments: [null, 5] },
    ];
    expect(bad.map(parseDayMove)).toEqual(bad.map(() => null));
  });
});

describe("czego nie da się przenieść", () => {
  const error = (patch: Partial<Entry>, date = "2026-12-24") =>
    dayMoveError(entry(A, patch), categoryById.get(patch.category_id ?? "food"), date, TODAY);

  it("zwykły wpis da się zawsze, także ze zwrotem i bez kategorii", () => {
    expect([error({}), error({ refunded: 5 }), error({ amount: 0, refunded: 14.5 }), error({}, "2020-01-01")]).toEqual([null, null, null, null]);
    expect(dayMoveError(entry(A, { category_id: null }), undefined, "2026-12-24", TODAY)).toBeNull();
  });

  it("opłata i rozbicie skarbonki mają dzień skądinąd, a przelew ze znajomym już się odbył", () => {
    expect(error({ transfer_id: B })).toMatch(/w transferze/);
    expect(error({ category_id: "broke" })).toMatch(/tylko usunąć/);
    expect(error({ friend_transfer_id: B })).toMatch(/z przyszłości/);
    expect(error({ friend_transfer_id: B }, "2026-12-22")).toBeNull();
  });
});

describe("komunikat", () => {
  it("mówi, co i dokąd, a po cofnięciu, gdzie znów jest", () => {
    const coffees = [entry(A), entry(B)];
    expect(movedMessage("Kawa", moveTo(coffees.slice(1), "2026-12-24"), TODAY)).toBe("Kawa: przeniesiono na 24 grudnia");
    expect(movedMessage("Kawa", moveTo(coffees, "2027-01-02"), TODAY)).toBe("Kawa ×2: przeniesiono na 2 stycznia 2027");
    expect(movedMessage("Kawa", moveBack(coffees, "2026-12-24"), TODAY)).toBe("Kawa ×2: z powrotem 23 grudnia");
  });
});

describe("salda po przeniesieniu i cofnięciu", () => {
  const DAYS = ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", TODAY, "2026-12-24", "2026-12-27"];

  interface Bank {
    id: string;
    main: boolean;
    opening: number;
    date: string;
    /** null = saldo podane przed migracją `balance_moment`. */
    at: string | null;
    complete: boolean;
  }

  const owner = (row: Entry, bank: Bank) => (row.account_id === null ? bank.main : row.account_id === bank.id);
  const later = (a: string, b: string) => Date.parse(a) > Date.parse(b) || (Date.parse(a) === Date.parse(b) && a > b);
  // Ta sama zasada co `account_balances` w bazie; wpis bez kategorii salda nie zmienia.
  const balance = (bank: Bank, rows: Entry[]) =>
    rows.reduce((sum, row) => {
      const type = categoryById.get(row.category_id ?? "")?.type;
      if (!type || !owner(row, bank) || row.date > TODAY) return sum;
      const counts = row.date > bank.date || (row.date === bank.date && (bank.at === null || later(row.moment ?? row.created_at, bank.at)));
      return counts ? sum + (type === "przychod" ? 1 : -1) * paidAmount(row) : sum;
    }, bank.opening);
  const accountsOf = (banks: Bank[], rows: Entry[]): AccountWithBalance[] =>
    banks.map((bank) => ({
      id: bank.id,
      name: bank.id,
      kind: "bank",
      icon: null,
      color: null,
      is_main: bank.main,
      is_hidden: false,
      opening_date: bank.date,
      opening_at: bank.at,
      opening_complete: bank.complete,
      balance: balance(bank, rows),
    }));

  /** Zapis taki, jaki robi serwer: same wpisy i poprawka sald sprzed ukrytej chwili. */
  function apply(banks: Bank[], rows: Entry[], move: DayMove, answer: BalanceAnswer) {
    const moved = move.ids.flatMap((id) => rows.find((row) => row.id === id) ?? []);
    const { settlement, patches } = planDayMove(moved, move, { categoryById, accounts: accountsOf(banks, rows), today: TODAY, now: NOW, answer });
    const patchOf = (id: string): DayPatch | undefined => patches.find(({ ids }) => ids.includes(id));
    return {
      settlement,
      rows: rows.map((row) => {
        const patch = patchOf(row.id);
        return patch ? { ...row, date: move.to, moment: patch.moment === undefined ? row.moment : patch.moment } : row;
      }),
      banks: banks.map((bank) => ({
        ...bank,
        opening: settlement.corrections.reduce((sum, c) => (c.account.id === bank.id ? sum + c.amount : sum), bank.opening),
      })),
    };
  }

  function live(seed: number) {
    let state = seed * 7_919 + 13;
    const next = () => (state = (state * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
    const pick = (n: number) => Math.floor(next() * n);

    const banks = [A, B].map((id, i): Bank => {
      const date = DAYS[pick(6)];
      const at = pick(3) === 0 ? null : `${date}T1${pick(9)}:40:00.123456+00:00`;
      return { id, main: i === 0, opening: 100_000, date, at, complete: pick(3) === 0 };
    });
    const rows = Array.from({ length: 6 }, (_, i): Entry => {
      const bank = banks[pick(2)];
      return entry(`wpis-${i}`, {
        amount: fromGrosze(100 + pick(9_000)),
        refunded: pick(5) === 0 ? 3 : 0,
        date: DAYS[pick(8)],
        category_id: ["food", "food", "pay", null][pick(4)],
        account_id: bank.main && pick(2) ? null : bank.id,
        created_at: `${DAYS[pick(6)]}T${10 + pick(9)}:15:00+00:00`,
        moment: [null, null, bank.at, NOW.toISOString()][pick(4)],
      });
    });
    const group = rows.filter(({ date }) => date === rows[0].date);
    const to = DAYS[pick(8)];
    if (to === rows[0].date) return null;

    const asked = apply(banks, rows, moveTo(group, to), {}).settlement.open;
    const answer: BalanceAnswer = Object.fromEntries(asked.map(({ accountId }) => [accountId, pick(2) ? "kept" : "changed"]));
    const after = apply(banks, rows, moveTo(group, to), answer);
    // Okno pytania pokazało saldo, które naprawdę wyszło.
    for (const { account, balance: said } of after.settlement.outcomes) {
      expect(balance(after.banks.find(({ id }) => id === account.id)!, after.rows)).toBe(said);
    }

    const undone = apply(after.banks, after.rows, moveBack(group, to), answer);
    expect(undone.settlement.open).toEqual([]);
    expect(undone.rows).toEqual(rows);
    expect(undone.banks).toEqual(banks);
    return asked.length;
  }

  it("cofnięcie oddaje te same wpisy i salda, bez pytania drugi raz", () => {
    const runs = Array.from({ length: 5_000 }, (_, i) => live(i + 1)).filter((asked) => asked !== null);
    expect(runs.length).toBeGreaterThan(4_000);
    // Próba ma sens, gdy często trafia w dzień podania salda, także na obu kontach naraz.
    expect(runs.filter((asked) => asked > 0).length).toBeGreaterThan(500);
    expect(runs.filter((asked) => asked > 1).length).toBeGreaterThan(10);
  });

  it("wpisy bez kategorii nie mylą chwil pozostałych", () => {
    const bank: Bank = { id: A, main: true, opening: 0, date: "2026-12-20", at: "2026-12-20T17:40:00+00:00", complete: true };
    const rows = [entry("bez", { category_id: null }), entry("kawa")];
    const { patches, amount } = planDayMove(rows, moveTo(rows, "2026-12-20"), { categoryById, accounts: accountsOf([bank], rows), today: TODAY, now: NOW, answer: {} });
    expect(amount).toBe(-1_450);
    expect(patches).toEqual([
      { ids: ["bez"], moment: undefined },
      { ids: ["kawa"], moment: NOW.toISOString() },
    ]);
  });
});
