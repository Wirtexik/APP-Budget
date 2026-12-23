// Powiadomienia (czysta logika). Nie mają własnej tabeli: wynikają ze stanu zaproszeń
// i przelewów, więc znikają same, gdy sprawa jest załatwiona, w każdej karcie i na
// każdym urządzeniu. Pobieranie: app/(app)/powiadomienia/route.ts.

import {
  friendTask,
  friendTransferHint,
  friendTransferText,
  type FriendTask,
  type FriendTransfer,
} from "@/lib/friend-transfers";
import type { Friend } from "@/lib/friends";

export interface Inbox {
  /** Także zaproszenia i dawni znajomi. */
  friends: Friend[];
  /** Niezamknięte przelewy i prośby, od ostatnio zmienionych. */
  transfers: FriendTransfer[];
}

/** Sprawa, która czeka na moją decyzję. */
export type Task =
  | { key: string; kind: "invite"; friend: Friend }
  | { key: string; kind: "transfer"; task: FriendTask; transfer: FriendTransfer };

/** Najpierw zaproszenia: bez ich przyjęcia nie ma dalszych spraw. */
export function tasksOf({ friends, transfers }: Inbox): Task[] {
  return [
    ...friends
      .filter(({ state }) => state === "zaprasza")
      .map((friend): Task => ({ key: friend.id, kind: "invite", friend })),
    ...transfers.flatMap((transfer): Task[] => {
      const task = friendTask(transfer);
      // Stan w kluczu: ta sama sprawa, która wróciła, jest znów nowa.
      return task ? [{ key: `${transfer.id}:${task}`, kind: "transfer", task, transfer }] : [];
    }),
  ];
}

/** Moje przelewy i prośby, na które druga osoba jeszcze nie odpowiedziała. */
export const waitingOf = ({ transfers }: Inbox) =>
  transfers.filter(({ outgoing, status }) => status === (outgoing ? "wyslany" : "prosba"));

/** „kuba zaprasza Cię do znajomych”, „kuba przesyła 50,00 zł”. */
export const taskText = (task: Task) =>
  task.kind === "invite"
    ? `${task.friend.name} zaprasza Cię do znajomych`
    : friendTransferText(task.transfer);

export const taskHint = (task: Task, today: string) =>
  task.kind === "invite"
    ? "Będziecie mogli przesyłać sobie zwroty i darowizny."
    : friendTransferHint(task.transfer, today);
