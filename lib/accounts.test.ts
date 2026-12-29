import { describe, expect, it } from "vitest";

import { BALANCE_ERROR, parseAccountInput, parseBalance, parseNewAccountInput } from "@/lib/account-input";
import { accountStyle } from "@/lib/account-style";
import {
  accountChoices,
  findAccount,
  kindLabel,
  pluralAccounts,
  totalBalance,
  totalChanges,
  totalsOn,
  visibleAccounts,
  type AccountWithBalance,
} from "@/lib/accounts";
import type { Category } from "@/lib/budget";

const account = (id: string, balance: number, patch: Partial<AccountWithBalance> = {}): AccountWithBalance => ({
  id,
  name: id,
  kind: "bank",
  icon: null,
  color: null,
  is_main: false,
  is_hidden: false,
  opening_date: "2026-12-01",
  opening_at: null,
  opening_complete: false,
  balance,
  ...patch,
});
const main = account("main", 947_800, { is_main: true });
const savings = account("savings", 1_124_000);
const old = account("old", 5_000, { is_hidden: true });
const accounts = [main, savings, old];
const visible = visibleAccounts(accounts);

describe("konta", () => {
  it("wpis bez konta należy do głównego", () => {
    expect(findAccount(accounts, null)).toBe(main);
    expect(findAccount(accounts, "old")).toBe(old);
    expect(findAccount(accounts, "brak")).toBeUndefined();
  });

  it("schowane konto jest do wyboru tylko tam, gdzie już je wybrano", () => {
    expect(accountChoices(accounts)).toEqual([main, savings]);
    expect(accountChoices(accounts, "old")).toEqual(accounts);
  });

  it("suma pomija schowane konta", () => {
    expect(totalBalance(accounts)).toBe(2_071_800);
  });

  it("odmienia i podpisuje", () => {
    expect([1, 2, 5, 12, 22].map((n) => `${n} ${pluralAccounts(n)}`)).toEqual([
      "1 konto",
      "2 konta",
      "5 kont",
      "12 kont",
      "22 konta",
    ]);
    expect(kindLabel("oszczednosci")).toBe("oszczędności");
  });
});

describe("suma w czasie", () => {
  const byId = new Map<string, Category>([
    ["food", { id: "food", name: "Jedzenie", type: "wydatek" }],
    ["pay", { id: "pay", name: "Wynagrodzenie", type: "przychod" }],
  ]);
  const entry = (date: string, amount: number, category_id: string | null, account_id: string | null = null, refunded = 0) => ({
    date,
    amount,
    refunded,
    category_id,
    account_id,
  });
  const move = (date: string, amount: number, from_account_id: string, to_account_id: string) => ({
    date,
    amount,
    from_account_id,
    to_account_id,
  });

  it("liczy wstecz: bez tego, co doszło po danym dniu", () => {
    const changes = totalChanges(
      [
        entry("2026-12-10", 7400, "pay"),
        entry("2026-12-20", 400.5, "food", "savings"),
        entry("2026-12-20", 999, null),
        entry("2026-12-20", 50, "food", "old"),
      ],
      [],
      [],
      byId,
      visible
    );
    expect(totalsOn(["2026-11-30", "2026-12-10", "2026-12-23"], 1_000_000, changes)).toEqual([
      300_050, 1_040_050, 1_000_000,
    ]);
  });

  it("wydatek liczy się w całości, a zwrot w dniu, w którym przyszedł", () => {
    const refund = (date: string, amount: number, account_id: string) => ({ date, amount, account_id });
    const changes = totalChanges(
      [entry("2026-12-10", 60, "food", "main", 40)],
      [],
      [refund("2026-12-15", 40, "savings"), refund("2026-12-16", 5, "old")],
      byId,
      visible
    );
    expect(totalsOn(["2026-12-09", "2026-12-10", "2026-12-15"], 100_000, changes)).toEqual([
      106_000, 96_000, 100_000,
    ]);
  });

  it("transfer zmienia sumę tylko wtedy, gdy jedno z kont jest schowane", () => {
    const changes = totalChanges(
      [],
      [
        move("2026-12-05", 500, "main", "savings"),
        move("2026-12-06", 100, "main", "old"),
        move("2026-12-07", 30, "old", "main"),
      ],
      [],
      byId,
      visible
    );
    expect(changes.map((c) => c.amount)).toEqual([-10_000, 3_000]);
  });

  it("dla jednego konta liczy się tylko to, co je zmienia", () => {
    const only = (accountId: string) =>
      totalChanges(
        [entry("2026-12-10", 100, "food"), entry("2026-12-11", 20, "food", "savings")],
        [move("2026-12-12", 500, "main", "savings"), move("2026-12-13", 70, "savings", "savings")],
        [{ date: "2026-12-14", amount: 40, account_id: "savings" }],
        byId,
        accounts.filter(({ id }) => id === accountId)
      ).map(({ amount }) => amount);
    expect(only("main")).toEqual([-10_000, -50_000]);
    expect(only("savings")).toEqual([-2_000, 4_000, 50_000]);
    expect(only("old")).toEqual([]);
  });
});

describe("saldo wpisane ręcznie", () => {
  it("może być zerem i minusem", () => {
    expect(["1 250,50", "0", "0,00", "−300", "-0,5", "-0"].map(parseBalance)).toEqual([
      1250.5, 0, 0, -300, -0.5, 0,
    ]);
  });

  it("odrzuca resztę", () => {
    expect(["", "-", "abc", "1,234", "--5", "100000000"].map(parseBalance)).toEqual(Array(6).fill(null));
  });
});

describe("formularz konta", () => {
  const good = { name: "  Revolut ", kind: "portfel", icon: "card", color: "blue", hidden: false, balance: "2150", date: "2026-12-23" };
  const today = "2026-12-23";

  it("czyści nazwę, a nieznany wygląd zamienia na domyślny", () => {
    expect(parseNewAccountInput(good, today)).toEqual({
      ok: true,
      value: { name: "Revolut", kind: "portfel", icon: "card", color: "blue", hidden: false, balance: 2150, date: today },
    });
    expect(parseAccountInput({ ...good, icon: "constructor", color: "#fff" })).toMatchObject({
      value: { icon: null, color: null },
    });
  });

  it("puste saldo to zero, a data nie może być z przyszłości", () => {
    const error = (patch: Record<string, unknown>) => {
      const result = parseNewAccountInput({ ...good, ...patch }, today);
      return result.ok ? null : result.error;
    };
    expect(parseNewAccountInput({ ...good, balance: " " }, today)).toMatchObject({ value: { balance: 0 } });
    expect(error({ balance: "sto" })).toBe(BALANCE_ERROR);
    expect(error({ date: "2026-12-24" })).toMatch(/przyszłości/);
    expect(error({ date: "2026-02-30" })).toBe("Podaj datę.");
    expect(error({ name: " " })).toBe("Podaj nazwę konta.");
    expect(error({ name: "x".repeat(41) })).toMatch(/40/);
    expect(error({ kind: "krypto" })).toBe("Wybierz rodzaj konta.");
    expect(parseNewAccountInput(null, today).ok).toBe(false);
  });

  it("ikona idzie za rodzajem, dopóki użytkownik nie wybierze swojej", () => {
    const icon = (patch: Partial<AccountWithBalance>) => accountStyle(account("x", 0, patch)).icon;
    expect(icon({ kind: "gotowka" })).not.toBe(icon({ kind: "bank" }));
    expect(icon({ kind: "gotowka", icon: "globe" })).toBe(icon({ kind: "bank", icon: "globe" }));
    expect(icon({ icon: "nieznana" })).toBe(icon({}));
  });
});
