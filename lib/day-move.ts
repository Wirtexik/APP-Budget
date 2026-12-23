// Przeniesienie wpisów na inny dzień, czyli przeciągnięcie w Kalendarzu, i jego cofnięcie
// (czysta logika). Zapis: lib/server/day-moves.ts.

import type { AccountWithBalance } from "@/lib/accounts";
import { entryMovement, settle, type BalanceAnswer, type Settlement } from "@/lib/balance-question";
import {
  categoryOf,
  fromGrosze,
  paidAmount,
  type Category,
  type CategoryRef,
  type Entry,
  type Id,
} from "@/lib/budget";
import { isPiggyBreak } from "@/lib/categories";
import { isId, linkedEntryError } from "@/lib/entry-input";
import { isDateKey } from "@/lib/history-query";
import { longDate } from "@/lib/piggy-bank";

export interface DayMove {
  ids: Id[];
  /** Dzień, z którego wychodzą. Gdy wpisu już tam nie ma, nic się nie zapisuje. */
  from: string;
  to: string;
  /** Tylko przy cofaniu: ukryte chwile sprzed przeniesienia, w kolejności `ids`. */
  moments: (string | null)[] | null;
}

const dayOf = (entries: Entry[]) => entries[0].date.slice(0, 10);

/** `entries` – takie same wpisy z jednego dnia. */
export const moveTo = (entries: Entry[], to: string): DayMove => ({
  ids: entries.map(({ id }) => id),
  from: dayOf(entries),
  to,
  moments: null,
});

/**
 * Cofnięcie przeniesienia na dzień `to`; `entries` – wpisy sprzed niego. Sama dawna data nie
 * wystarcza: odpowiedź na pytanie o saldo zostałaby we wpisie jako jego ukryta chwila i przy
 * następnej zmianie saldo policzyłoby się źle.
 */
export const moveBack = (entries: Entry[], to: string): DayMove => ({
  ids: entries.map(({ id }) => id),
  from: to,
  to: dayOf(entries),
  moments: entries.map(({ moment }) => moment),
});

/** Id trafiają do adresu zapytania, więc ich liczba musi mieć granicę. */
const MAX_ENTRIES = 100;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

const isMoment = (value: unknown): value is string | null =>
  value === null ||
  (typeof value === "string" && MOMENT.test(value) && !Number.isNaN(Date.parse(value)));

/** Dane z przeglądarki; null, gdy to nie jest przeniesienie. */
export function parseDayMove(raw: unknown): DayMove | null {
  const data = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const { ids, from, to, moments } = data;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_ENTRIES) return null;
  if (!ids.every(isId) || new Set(ids).size < ids.length) return null;
  if (typeof from !== "string" || typeof to !== "string") return null;
  if (!isDateKey(from) || !isDateKey(to) || from === to) return null;
  if (moments === null) return { ids, from, to, moments };
  const complete = Array.isArray(moments) && moments.length === ids.length && moments.every(isMoment);
  return complete ? { ids, from, to, moments } : null;
}

/** Czemu dnia tego wpisu nie da się zmienić wprost; null, gdy się da. */
export function fixedDayReason(
  { transfer_id }: Pick<Entry, "transfer_id">,
  category: CategoryRef | undefined
): string | null {
  if (isPiggyBreak(category)) return "Rozbicie skarbonki można tylko usunąć.";
  return transfer_id === null ? null : "To opłata za transfer. Zmień dzień w transferze.";
}

/** Czemu wpisu nie da się przenieść na ten dzień; null, gdy się da. */
export function dayMoveError(
  entry: Entry,
  category: Category | undefined,
  date: string,
  today: string
): string | null {
  const type = category?.type;
  const same = { amount: fromGrosze(paidAmount(entry)), type: type ?? "wydatek", date };
  return fixedDayReason(entry, category) ?? linkedEntryError(entry, type, same, today);
}

/** Wpisy, które dostają tę samą ukrytą chwilę; undefined = zostaje, jaka jest. */
export interface DayPatch {
  ids: Id[];
  moment: string | null | undefined;
}

export interface DayMovePlan {
  settlement: Settlement;
  patches: DayPatch[];
  /** Suma przenoszonych wpisów, ze znakiem. */
  amount: number;
}

/** Co przeniesienie zrobi z saldami i co trzeba zapisać. `entries` w kolejności `move.ids`. */
export function planDayMove(
  entries: Entry[],
  { to, moments: previous }: DayMove,
  {
    categoryById,
    ...context
  }: {
    categoryById: Map<Id, Category>;
    accounts: AccountWithBalance[];
    today: string;
    now: Date;
    answer: BalanceAnswer;
  }
): DayMovePlan {
  const typeOf = (entry: Entry) => categoryOf(entry, categoryById)?.type;
  // Wpis bez kategorii nie rusza sald, więc rozliczenie go nie obejmuje.
  const counted = entries.filter(typeOf);
  const before = counted.flatMap((entry) => entryMovement(entry, typeOf(entry)));
  const settlement = settle({
    ...context,
    before,
    after: counted.flatMap((entry) => {
      const { amount, refunded, account_id, created_at } = entry;
      const moved = { amount, refunded, account_id, date: to };
      // Nowy dzień to dla salda nowy wpis, a cofnięty wraca do swojej dawnej chwili.
      const moment = previous && (previous[entries.indexOf(entry)] ?? created_at);
      return entryMovement({ ...moved, moment }, typeOf(entry));
    }),
  });

  const patches = new Map<DayPatch["moment"], Id[]>();
  entries.forEach((entry, i) => {
    const moment = previous ? previous[i] : settlement.moments[counted.indexOf(entry)];
    patches.set(moment, [...(patches.get(moment) ?? []), entry.id]);
  });
  return {
    settlement,
    patches: [...patches].map(([moment, ids]) => ({ ids, moment })),
    amount: before.reduce((sum, change) => sum + change.amount, 0),
  };
}

/** „Kawa ×3: przeniesiono na 24 grudnia”, a po cofnięciu „Kawa ×3: z powrotem 23 grudnia”. */
export function movedMessage(title: string, { ids, to, moments }: DayMove, today: string) {
  const name = ids.length > 1 ? `${title} ×${ids.length}` : title;
  const day = longDate(to, today);
  return moments ? `${name}: z powrotem ${day}` : `${name}: przeniesiono na ${day}`;
}
