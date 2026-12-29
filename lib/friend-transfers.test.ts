import { describe, expect, it } from "vitest";

import {
  friendLinkText,
  friendRemovalNote,
  friendTask,
  friendTransferHint,
  friendTransferText,
  type FriendTransfer,
  type FriendTransferStatus,
} from "@/lib/friend-transfers";

const TODAY = "2026-12-23";
const plain = (text: string) => text.replace(/\s/g, " ");
const transfer = (outgoing: boolean, status: FriendTransferStatus, patch: Partial<FriendTransfer> = {}): FriendTransfer => ({
  id: "f",
  friendId: "k",
  friend: "kuba",
  outgoing,
  kind: "zwrot",
  status,
  amount: 5_000,
  title: "Kolacja",
  date: status === "prosba" || status === "odmowa" ? null : "2026-12-22",
  expenseDate: "2026-12-20",
  changedAt: "2026-12-22T10:00:00Z",
  ...patch,
});

const STATUSES: FriendTransferStatus[] = ["prosba", "odmowa", "wyslany", "odrzucony", "przyjety"];

describe("przelewy ze znajomymi", () => {
  it("wie, kto ma teraz coś zrobić: nigdy obie osoby naraz", () => {
    const tasks = (outgoing: boolean) => STATUSES.map((status) => friendTask({ outgoing, status }));
    expect(tasks(true)).toEqual(["pay", null, null, "declined", null]);
    expect(tasks(false)).toEqual([null, "refused", "accept", null, null]);
  });

  it("mówi, co się stało, bez odmieniania nazwy", () => {
    const text = (outgoing: boolean) => STATUSES.map((status) => plain(friendTransferText(transfer(outgoing, status))));
    expect(text(true)).toEqual([
      "kuba prosi o 50,00 zł",
      "Odrzucona prośba o 50,00 zł",
      "Twój przelew 50,00 zł",
      "kuba nie przyjmuje 50,00 zł",
      "Ty → kuba",
    ]);
    expect(text(false)).toEqual([
      "Twoja prośba o 50,00 zł",
      "kuba odrzuca prośbę o 50,00 zł",
      "kuba przesyła 50,00 zł",
      "Odrzucony przelew 50,00 zł",
      "kuba → Ty",
    ]);
  });

  it("w drugiej linii jest nazwa, gdy nie ma jej w pierwszej, i właściwy dzień", () => {
    expect(friendTransferHint(transfer(true, "prosba"), TODAY)).toBe("zwrot · Kolacja · 20 grudnia");
    expect(friendTransferHint(transfer(false, "prosba", { expenseDate: null }), TODAY)).toBe("kuba · zwrot · Kolacja");
    expect(friendTransferHint(transfer(true, "wyslany", { kind: "darowizna" }), TODAY)).toBe("kuba · darowizna · Kolacja · 22 grudnia");
  });

  it("przy wpisie mówi, z kim i czy już przyjęty", () => {
    const link = (outgoing: boolean, status: FriendTransferStatus) => friendLinkText({ friend: "kuba", outgoing, status });
    expect([link(true, "wyslany"), link(true, "odrzucony"), link(true, "przyjety"), link(false, "przyjety")]).toEqual([
      "do: kuba · czeka na przyjęcie",
      "do: kuba · nieprzyjęty",
      "do: kuba",
      "od: kuba",
    ]);
  });

  it("przed usunięciem wpisu mówi, co stanie się z przelewem", () => {
    const note = (outgoing: boolean, status: FriendTransferStatus) => friendRemovalNote({ friend: "kuba", outgoing, status });
    expect(note(false, "przyjety")).toMatch(/znów będzie czekał/);
    expect(note(true, "wyslany")).toMatch(/zniknie/);
    expect(note(true, "przyjety")).toMatch(/zostanie/);
    expect(note(true, "odrzucony")).toBeNull();
  });
});
