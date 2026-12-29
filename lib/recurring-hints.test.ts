import { describe, expect, it } from "vitest";

import { shiftDay, type Category } from "@/lib/budget";
import { findHints, hintKey, isHintKey, type RepeatRow } from "@/lib/recurring-hints";
import type { Rule } from "@/lib/recurring-plan";

const TODAY = "2026-12-23";
const category = (id: string, name: string, type: Category["type"] = "wydatek"): Category => ({ id, name, type });
const byId = new Map(
  [category("fun", "Rozrywka"), category("food", "Jedzenie"), category("bills", "Rachunki"), category("pay", "Wynagrodzenie", "przychod"), category("piggy", "Skarbonka")].map((c) => [c.id, c])
);

const row = (date: string, description: string | null, amount: number, category_id = "fun"): RepeatRow => ({
  date,
  description,
  amount,
  refunded: 0,
  category_id,
  account_id: null,
});
const rows = (dates: string[], description: string | null, amounts: number | number[], category_id?: string) =>
  dates.map((date, i) => row(date, description, Array.isArray(amounts) ? amounts[i] : amounts, category_id));
const find = (list: RepeatRow[], { rules = [], hidden = [] }: { rules?: Rule[]; hidden?: string[] } = {}, today = TODAY) =>
  findHints([...list].sort((a, b) => a.date.localeCompare(b.date)), rules, byId, new Set(hidden), today);
const rule = (description: string | null, category_id = "fun") => ({ description, category_id }) as Rule;

const SPOTIFY = ["2026-09-14", "2026-10-14", "2026-11-14", "2026-12-14"];

describe("findHints", () => {
  it("rozpoznaje abonament i podaje następny termin oraz koszt roczny", () => {
    expect(find(rows(SPOTIFY, "Spotify", 23.99))).toEqual([
      {
        key: "stala:wydatek:spotify",
        title: "Spotify",
        description: "Spotify",
        category: byId.get("fun"),
        accountId: null,
        amount: 2_399,
        frequency: "monthly",
        intervalCount: 1,
        since: "2026-09-14",
        next: "2027-01-14",
        yearly: 28_788,
      },
    ]);
  });

  it("wystarczą dwa razy, ale tylko co miesiąc i co do grosza", () => {
    const twice = ["2026-11-14", "2026-12-14"];
    expect(find(rows(twice, "Netflix", 43))).toHaveLength(1);
    expect(find(rows(twice, "Netflix", [43, 45]))).toEqual([]);
    expect(find(rows(["2026-12-14", "2026-12-21"], "Obiad", 25))).toEqual([]);
    // Kawa kupowana częściej, której dwa zakupy przypadkiem dzieli miesiąc.
    expect(find(rows(["2026-11-03", "2026-11-20", "2026-12-20"], "Kawa", 14.5))).toEqual([]);
  });

  it("znosi weekendy, niewielką podwyżkę i różną pisownię", () => {
    const list = [row("2026-10-09", "siłownia", 119), row("2026-11-10", "Silownia", 129), row("2026-12-11", "Siłownia", 129)];
    expect(find(list).map(({ title, amount, since, next }) => [title, amount, since, next])).toEqual([["Siłownia", 12_900, "2026-10-09", "2027-01-11"]]);
  });

  it("zna też tydzień, dwa tygodnie i kwartał, a koniec miesiąca zostaje końcem miesiąca", () => {
    const every = (days: number) => [0, 1, 2].map((n) => shiftDay("2026-12-19", -days * n));
    const rhythm = (dates: string[]) => find(rows(dates, "Angielski", 80)).map(({ frequency, intervalCount, next }) => [frequency, intervalCount, next]);
    expect(rhythm(every(7))).toEqual([["weekly", 1, "2026-12-26"]]);
    expect(rhythm(every(14))).toEqual([["weekly", 2, "2027-01-02"]]);
    expect(rhythm(["2026-06-15", "2026-09-15", "2026-12-15"])).toEqual([["monthly", 3, "2027-03-15"]]);
    expect(find(rows(["2026-08-31", "2026-09-30", "2026-10-31"], "Czynsz", 900), {}, "2026-11-02")[0].next).toBe("2026-11-30");
  });

  it("zwykłe zakupy to nie abonament", () => {
    // Co sobotę, ale za każdym razem za inną kwotę.
    expect(find(rows(["2026-12-05", "2026-12-12", "2026-12-19"], "Lidl", [142.7, 89, 186.4], "food"))).toEqual([]);
    expect(find(rows(["2026-10-02", "2026-11-20", "2026-12-15"], "Apteka", 40))).toEqual([]);
    expect(find(rows(SPOTIFY, "Do skarbonki", 100, "piggy"))).toEqual([]);
  });

  it("milczy, gdy zlecenie już jest, płatność się skończyła albo padło „Nie podpowiadaj”", () => {
    const list = rows(SPOTIFY, "Spotify", 23.99);
    expect(find(list, { rules: [rule("spotify ")] })).toEqual([]);
    expect(find(list, { hidden: [hintKey("wydatek", "SPOTIFY")] })).toEqual([]);
    expect(find(list, {}, "2027-02-01")).toEqual([]);
    expect(find(list, {}, "2027-01-20")).toHaveLength(1);
  });

  it("bez opisu patrzy na kategorię i kwotę, a wpływy też podpowiada", () => {
    const bills = [...rows(SPOTIFY, null, 59.99, "bills"), ...rows(["2026-12-02", "2026-12-15"], null, 12, "bills")];
    expect(find(bills).map(({ title, description, amount }) => [title, description, amount])).toEqual([["Rachunki", "", 5_999]]);
    expect(find(bills, { rules: [rule(null, "bills")] })).toEqual([]);
    expect(find(rows(["2026-10-10", "2026-11-10", "2026-12-10"], "Wypłata", 7400, "pay"))[0].category.type).toBe("przychod");
  });

  it("pokazuje najwyżej trzy, od najdroższej, a każdą raz", () => {
    const list = ["A", "B", "C", "D"].flatMap((name, i) => rows(SPOTIFY, name, 10 * (i + 1)));
    expect(find(list).map(({ title }) => title)).toEqual(["D", "C", "B"]);
    const same = [...rows(SPOTIFY, null, 30, "bills"), ...rows(SPOTIFY.map((day) => shiftDay(day, 3)), null, 50, "bills")];
    expect(find(same).map(({ amount }) => amount)).toEqual([5_000]);
  });
});

describe("klucz „Nie podpowiadaj”", () => {
  it("mieści się w kolumnie i nie przyjmuje obcych wartości", () => {
    const long = hintKey("przychod", "Ą".repeat(300));
    expect([long.length <= 120, isHintKey(long), isHintKey("limit:1"), isHintKey(`stala:${"x".repeat(200)}`), isHintKey(5)]).toEqual([true, true, false, false, false]);
  });
});
