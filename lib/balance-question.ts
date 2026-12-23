// Czy saldo konta już coś uwzględnia (czysta logika).
//
// Konto pamięta chwilę, w której podano saldo, a wpis chwilę, w której go zapisano. Tak
// samo liczy baza (`account_balances`):
//   - wcześniejszy dzień jest już w saldzie, a późniejszy je zmienia,
//   - w dniu podania salda decyduje chwila: zapisane przed nią jest w nim na zawsze, także
//     po poprawce albo usunięciu.
// Zostaje jeden niepewny przypadek: wpis z tego dnia dodany później. Mógł być po podaniu
// salda albo przed nim (ktoś dopisuje wieczorem poranne zakupy). Zgadywanie psułoby saldo
// po cichu, więc aplikacja pyta, a odpowiedź zapisuje jako ukrytą chwilę. Nie pyta, gdy
// przy wyrównaniu padło, że wszystko z tego dnia jest już wpisane.
// Każdy nowy sposób zapisu musi przechodzić przez `settle`.

import type { Account, AccountWithBalance } from "@/lib/accounts";
import {
  paidAmount,
  shiftDay,
  toGrosze,
  type CategoryType,
  type Entry,
  type Id,
} from "@/lib/budget";
import { pastDayLabel } from "@/lib/dashboard";
import { isId } from "@/lib/entry-input";
import type { Refund } from "@/lib/refunds";
import { warsawDay, warsawTime } from "@/lib/today";
import type { TransferInput } from "@/lib/transfer-input";

/** Zmiana salda jednego konta. */
export interface BalanceChange {
  /** null = konto główne. */
  accountId: Id | null;
  /** W groszach, ze znakiem. */
  amount: number;
  date: string;
  /** Kiedy to zapisano albo co wynika z odpowiedzi; null = dopiero do zapisania. */
  moment: string | null;
}

/** Wpis, transfer albo zwrot jako zmiany sald. Transfer zmienia dwa konta. */
export type Movement = BalanceChange[];

interface Saved {
  moment?: string | null;
  created_at?: string;
}
const momentOf = ({ moment, created_at }: Saved) => moment ?? created_at ?? null;

/** Liczy się kwota zapłacona, bo tyle zeszło z konta. Wpis bez kategorii salda nie zmienia. */
export function entryMovement(
  entry: Pick<Entry, "amount" | "refunded" | "date" | "account_id"> & Saved,
  type: CategoryType | undefined
): Movement {
  if (!type) return [];
  const amount = (type === "przychod" ? 1 : -1) * paidAmount(entry);
  const date = entry.date.slice(0, 10);
  return [{ accountId: entry.account_id, amount, date, moment: momentOf(entry) }];
}

/** Zwrot wpływa na konto, które wybrał odbiorca, w dniu, w którym przyszedł. */
export const refundMovement = (
  refund: Pick<Refund, "account_id" | "amount" | "date"> & Saved
): Movement => [
  {
    accountId: refund.account_id,
    amount: toGrosze(refund.amount),
    date: refund.date.slice(0, 10),
    moment: momentOf(refund),
  },
];

/**
 * Opłata schodzi z konta, z którego wychodzi transfer. Odłożenie na cel, który leży na tym
 * samym koncie, niczego nie przesuwa.
 */
export const transferMovement = ({
  from,
  to,
  amount,
  fee,
  date,
  fromMoment = null,
  toMoment = null,
}: Pick<TransferInput, "from" | "to" | "amount" | "fee" | "date"> & {
  /** Zapisanego transferu; pieniądze schodzą i dochodzą w różnych chwilach. */
  fromMoment?: string | null;
  toMoment?: string | null;
}): Movement => {
  if (from === to) return [];
  const day = date.slice(0, 10);
  const total = toGrosze(amount) + toGrosze(fee ?? 0);
  return [
    { accountId: from, amount: -total, date: day, moment: fromMoment },
    { accountId: to, amount: toGrosze(amount), date: day, moment: toMoment },
  ];
};

type Setting = Pick<Account, "opening_date" | "opening_at">;

/**
 * Godzina podania salda: „18:40”. null, gdy jej nie znamy (saldo sprzed tej zmiany) albo
 * podano je na wcześniejszy dzień.
 */
export const settingHour = ({ opening_date, opening_at }: Setting) =>
  opening_at !== null && warsawDay(new Date(opening_at)) === opening_date
    ? warsawTime(new Date(opening_at))
    : null;

/** „dziś o 18:40”, „20 grudnia o 18:40”, a bez godziny samo „20 grudnia”. */
export function settingLabel(setting: Setting, today: string) {
  const hour = settingHour(setting);
  const day = pastDayLabel(setting.opening_date, today);
  return hour ? `${day} o ${hour}` : day;
}

export interface BalanceChoice {
  accountId: Id;
  account: string;
  /** Kiedy podano saldo: „dziś o 18:40”. */
  since: string;
  /** Sama godzina do przycisków; null, gdy jej nie znamy. */
  hour: string | null;
  /** Saldo po zapisie, gdy to było wcześniej, więc konto już to uwzględnia. */
  kept: number;
  /** Saldo po zapisie, gdy to było później. */
  changed: number;
}

export interface BalanceQuestion {
  /** Wpis i transfer: kiedy były. Przelew od znajomego: czy pieniądze już wtedy doszły. */
  kind: "entry" | "arrival";
  /** „Kawa, −14,50 zł”. */
  subject: string;
  choices: BalanceChoice[];
}

/** Odpowiedź dla każdego konta z pytania. */
export type BalanceAnswer = Partial<Record<Id, "kept" | "changed">>;

export function parseBalanceAnswer(raw: unknown): BalanceAnswer {
  const answer: BalanceAnswer = {};
  if (typeof raw !== "object" || raw === null) return answer;
  for (const [id, value] of Object.entries(raw)) {
    if (isId(id) && (value === "kept" || value === "changed")) answer[id] = value;
  }
  return answer;
}

/** Tyle dni bank może rozliczać przelew albo zlecenie; obejmuje weekend. */
export const SETTLING_DAYS = 4;

/**
 * Dzień, z którym przyjmowany przelew trafia do odbiorcy. Zwykle jest to dzień wysłania.
 * Gdy saldo podano później, pieniądze mogły dojść przed tym albo po tym, więc bierzemy
 * dzień podania salda i `settle` o to pyta. „Były już” wraca do dnia wysłania, a przelew
 * sprzed wielu dni doszedł na pewno.
 */
export function arrivalDate(sent: string, account: Account, answer: BalanceAnswer) {
  const set = account.opening_date;
  const open = set > sent && sent >= shiftDay(set, -SETTLING_DAYS);
  return open && answer[account.id] !== "kept" ? set : sent;
}

/** Konto ruszone przez zapis. */
export interface AccountOutcome {
  account: AccountWithBalance;
  /** Saldo po zapisie. */
  balance: number;
  /** Ile z tego dał nowy wpis albo transfer. */
  applied: number;
  /** Wszystko było przed podaniem salda, więc zapis go nie zmienia. */
  included: boolean;
}

export interface BalanceCorrection {
  account: AccountWithBalance;
  /** O tyle trzeba przesunąć saldo początkowe, żeby dzisiejsze się zgadzało. */
  amount: number;
}

export interface Settlement {
  /** Konta, o które trzeba zapytać; puste, gdy wszystko wiadomo. */
  open: BalanceChoice[];
  outcomes: AccountOutcome[];
  /** Tylko dla sald sprzed ukrytej chwili (`opening_at` = null). */
  corrections: BalanceCorrection[];
  /** Chwila do zapisania przy kolejnych zmianach z `after`; undefined = zostaje, jak jest. */
  moments: (string | undefined)[];
}

type Standing =
  /** Po podaniu salda, więc je zmienia. */
  | "after"
  /** Przed podaniem salda, więc jest już w nim. */
  | "before"
  /** Z datą z przyszłości: jeszcze nic nie zmienia. */
  | "future"
  /** Z dnia podania salda, ale nie wiadomo, czy przed tą chwilą, czy po niej. */
  | "unknown";

// Baza podaje chwile z dokładnością do mikrosekund, a `Date` ją obcina. Przy tej samej
// milisekundzie rozstrzyga zapis tekstowy, zawsze w tej samej strefie.
function isLater(moment: string, than: string) {
  const difference = Date.parse(moment) - Date.parse(than);
  return difference === 0 ? moment > than : difference > 0;
}

function standingOf(
  { date, moment }: BalanceChange,
  account: Account,
  today: string,
  arriving: boolean
): Standing {
  if (date > today) return "future";
  if (date !== account.opening_date) return date > account.opening_date ? "after" : "before";
  // Saldo podane przed migracją 20261223220000: do wyrównania niepewny jest cały dzień.
  if (account.opening_at === null) return "unknown";
  if (moment !== null) return isLater(moment, account.opening_at) ? "after" : "before";
  // Przelew od znajomego mógł dojść wcześniej, choćby wszystko inne było wpisane.
  return account.opening_complete && !arriving ? "after" : "unknown";
}

/**
 * Zapisane, zanim podano saldo, więc było już w nim i zostaje w nim także po poprawce dnia
 * albo konta. Wyjątki: plan na ten dzień mógł się wykonać już po tej chwili, a saldo podane
 * na wcześniejszy dzień to stan z rana, więc liczą się wszystkie wpisy z tą datą.
 */
function countedAlready({ date, moment }: BalanceChange, account: Account) {
  const { opening_at, opening_date } = account;
  if (moment === null || opening_at === null || settingHour(account) === null) return false;
  if (isLater(moment, opening_at)) return false;
  return date < opening_date || date <= warsawDay(new Date(moment));
}

/** Na pewno po podaniu salda, nawet gdy zegar serwera spóźnia się wobec bazy. */
const momentAfter = (setting: string, now: Date) =>
  new Date(Math.max(now.getTime(), Date.parse(setting) + 1)).toISOString();

/**
 * Co zapis zrobi z saldami. `before` – ruch sprzed zmiany (pusty dla nowego wpisu),
 * `after` – po zmianie (pusty przy usuwaniu), w tej samej kolejności kont.
 */
export function settle({
  accounts,
  before,
  after,
  today,
  now,
  answer,
  arriving = false,
}: {
  accounts: AccountWithBalance[];
  before: Movement;
  after: Movement;
  today: string;
  now: Date;
  answer: BalanceAnswer;
  /** Przyjmowany przelew: nie wiadomo, kiedy pieniądze doszły. */
  arriving?: boolean;
}): Settlement {
  const settlement: Settlement = {
    open: [],
    outcomes: [],
    corrections: [],
    moments: after.map(() => undefined),
  };

  for (const account of accounts) {
    const owns = ({ accountId }: BalanceChange) =>
      accountId === null ? account.is_main : accountId === account.id;
    const removed = before.filter(owns);
    const added = after.flatMap((change, index) => {
      if (!owns(change)) return [];
      // Przy swojej chwili zostaje poprawka bez zmiany dnia i konta oraz to, co na pewno było
      // już w saldzie, np. zły dzień poprawiony dopiero po wyrównaniu.
      const previous = before[index];
      const inPlace = previous && owns(previous) && previous.date === change.date;
      const known = previous && (inPlace || countedAlready(previous, account));
      return [{ ...change, moment: known ? previous.moment : change.moment, index }];
    });
    if (removed.length === 0 && added.length === 0) continue;

    const standing = (change: BalanceChange) => standingOf(change, account, today, arriving);
    const total = (changes: BalanceChange[], wanted: Standing) =>
      changes.reduce((sum, c) => (standing(c) === wanted ? sum + c.amount : sum), 0);
    const kept = account.balance - total(removed, "after") + total(added, "after");
    // Bez odpowiedzi baza liczyłaby niepewne ruchy jako późniejsze.
    const changed = kept - total(removed, "unknown") + total(added, "unknown");
    const reply = answer[account.id];
    const keep = reply === "kept";

    if (kept !== changed && !reply) {
      settlement.open.push({
        accountId: account.id,
        account: account.name,
        since: settingLabel(account, today),
        hour: settingHour(account),
        kept,
        changed,
      });
    }
    if (account.opening_at === null) {
      if (keep && kept !== changed) {
        settlement.corrections.push({ account, amount: kept - changed });
      }
    } else {
      for (const change of added) {
        if (change.date !== account.opening_date || change.moment !== null) continue;
        settlement.moments[change.index] =
          keep && standing(change) === "unknown"
            ? account.opening_at
            : momentAfter(account.opening_at, now);
      }
    }

    settlement.outcomes.push({
      account,
      balance: keep ? kept : changed,
      applied: total(added, "after") + (keep ? 0 : total(added, "unknown")),
      included: [...removed, ...added].every((change) => {
        const known = standing(change);
        return known === "before" || (keep && known === "unknown");
      }),
    });
  }
  return settlement;
}
