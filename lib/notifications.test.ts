import { describe, expect, it } from "vitest";

import type { FriendTransfer, FriendTransferStatus } from "@/lib/friend-transfers";
import type { Friend, FriendState } from "@/lib/friends";
import { tasksOf, waitingOf } from "@/lib/notifications";

const friend = (name: string, state: FriendState): Friend => ({ id: name, name, state });
const transfer = (id: string, outgoing: boolean, status: FriendTransferStatus): FriendTransfer => ({
  id,
  friendId: "kuba",
  friend: "kuba",
  outgoing,
  kind: "zwrot",
  status,
  amount: 100,
  title: "Kawa",
  date: null,
  expenseDate: null,
  changedAt: "2026-12-23T10:00:00Z",
});

const inbox = {
  friends: [friend("ania", "zaprasza"), friend("kuba", "znajomy"), friend("ola", "zaproszony")],
  transfers: [
    transfer("do przyjęcia", false, "wyslany"),
    transfer("moja prośba", false, "prosba"),
    transfer("ktoś prosi", true, "prosba"),
    transfer("wysłany", true, "wyslany"),
    transfer("odrzucony", true, "odrzucony"),
    transfer("odrzucony przeze mnie", false, "odrzucony"),
    transfer("odmówiona przeze mnie", true, "odmowa"),
  ],
};

describe("powiadomienia", () => {
  it("to zaproszenia i sprawy, które czekają na moją decyzję", () => {
    expect(tasksOf(inbox).map(({ key }) => key)).toEqual([
      "ania",
      "do przyjęcia:accept",
      "ktoś prosi:pay",
      "odrzucony:declined",
    ]);
    expect(tasksOf({ friends: [], transfers: [] })).toEqual([]);
  });

  it("na drugą osobę czekają tylko moje przelewy i prośby bez odpowiedzi", () => {
    expect(waitingOf(inbox).map(({ id }) => id)).toEqual(["moja prośba", "wysłany"]);
  });
});
