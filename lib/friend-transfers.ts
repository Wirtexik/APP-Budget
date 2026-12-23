// Przelewy i prośby między znajomymi (czysta logika), z punktu widzenia zalogowanej
// osoby. Stany zmieniają tylko funkcje w bazie (migracja
// 20261223180000_friends_refunds.sql); woła je lib/server/friend-decisions.ts.
//
// Nazwy znajomego nie da się pewnie odmienić, a o jego płci nic nie wiemy. Dlatego
// w tekstach nazwa stoi w mianowniku, a czasownik w czasie teraźniejszym: „kuba prosi
// o 50,00 zł”.

import type { Id } from "@/lib/budget";
import { money } from "@/lib/money";
import { longDate } from "@/lib/piggy-bank";

/** Darowizna to u odbiorcy przychód, a zwrot obniża jego wydatek. */
export type FriendTransferKind = "darowizna" | "zwrot";

/**
 * `prosba` – czeka na decyzję osoby, która ma oddać; `odmowa` – nie odda.
 * `wyslany` – czeka na decyzję odbiorcy; `odrzucony` – odbiorca nie przyjmuje.
 * `przyjety` – obie osoby mają swój zapis.
 */
export type FriendTransferStatus = "prosba" | "odmowa" | "wyslany" | "odrzucony" | "przyjety";

export interface FriendTransfer {
  id: Id;
  friendId: Id;
  /** Nazwa drugiej osoby. */
  friend: string;
  /** Pieniądze idą ode mnie, także wtedy, gdy ktoś dopiero o nie prosi. */
  outgoing: boolean;
  kind: FriendTransferKind;
  status: FriendTransferStatus;
  /** W groszach. */
  amount: number;
  title: string;
  /** Dzień przelewu; null, dopóki to prośba. */
  date: string | null;
  /** Z którego dnia jest wydatek, o którego zwrot ktoś prosi. */
  expenseDate: string | null;
  changedAt: string;
}

/** Z kim i na jakim etapie jest przelew, do którego należy wpis. */
export type FriendLink = Pick<FriendTransfer, "friend" | "outgoing" | "status">;

/** Co mam zrobić; null, gdy czekam na drugą osobę albo sprawa jest zamknięta. */
export type FriendTask = "accept" | "pay" | "declined" | "refused";

export function friendTask({
  outgoing,
  status,
}: Pick<FriendTransfer, "outgoing" | "status">): FriendTask | null {
  if (status === "wyslany" && !outgoing) return "accept";
  if (status === "prosba" && outgoing) return "pay";
  if (status === "odrzucony" && outgoing) return "declined";
  if (status === "odmowa" && !outgoing) return "refused";
  return null;
}

/** Pierwsza linia powiadomienia: „kuba prosi o 50,00 zł”, „Twój przelew 50,00 zł”. */
export function friendTransferText({
  friend,
  outgoing,
  status,
  amount,
}: Pick<FriendTransfer, "friend" | "outgoing" | "status" | "amount">) {
  const sum = money(amount);
  switch (status) {
    case "prosba":
      return outgoing ? `${friend} prosi o ${sum}` : `Twoja prośba o ${sum}`;
    case "odmowa":
      return outgoing ? `Odrzucona prośba o ${sum}` : `${friend} odrzuca prośbę o ${sum}`;
    case "wyslany":
      return outgoing ? `Twój przelew ${sum}` : `${friend} przesyła ${sum}`;
    case "odrzucony":
      return outgoing ? `${friend} nie przyjmuje ${sum}` : `Odrzucony przelew ${sum}`;
    case "przyjety":
      return outgoing ? `Ty → ${friend}` : `${friend} → Ty`;
  }
}

/** Druga linia: „zwrot · Kolacja · 20 grudnia”; z nazwą osoby, gdy nie ma jej w pierwszej. */
export function friendTransferHint(transfer: FriendTransfer, today: string) {
  const { friend, kind, title, date, expenseDate } = transfer;
  const day = date ?? expenseDate;
  return [
    !friendTransferText(transfer).includes(friend) && friend,
    kind,
    title,
    day && longDate(day, today),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Dopisek przy wpisie na liście: „do: kuba · czeka na przyjęcie”. */
export function friendLinkText({ friend, outgoing, status }: FriendLink) {
  if (!outgoing) return `od: ${friend}`;
  if (status === "wyslany") return `do: ${friend} · czeka na przyjęcie`;
  return status === "odrzucony" ? `do: ${friend} · nieprzyjęty` : `do: ${friend}`;
}

/** Co usunięcie wpisu zrobi z przelewem; null, gdy nic poza samym wpisem. */
export function friendRemovalNote({ outgoing, status }: FriendLink): string | null {
  if (!outgoing) return "Przelew znów będzie czekał na Twoją decyzję.";
  if (status === "wyslany") return "Przelew zniknie też u drugiej osoby.";
  return status === "przyjety"
    ? "Przelew jest już przyjęty, więc u drugiej osoby zapis zostanie."
    : null;
}
