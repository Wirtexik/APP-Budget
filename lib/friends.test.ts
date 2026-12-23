import { describe, expect, it } from "vitest";

import { cleanCode, formatCode, friendsOnly, inviteReply, type InviteResult } from "@/lib/friends";

describe("kod znajomego", () => {
  it("przyjmuje każdy zapis tego samego kodu", () => {
    expect(["K7QF-2MXD", "k7qf2mxd", " K7QF 2MXD ", "k7qf–2mxd"].map(cleanCode)).toEqual(Array(4).fill("K7QF2MXD"));
    expect(cleanCode("K7QF-2MXD-NADMIAR")).toBe("K7QF2MXD");
    expect(cleanCode("--")).toBe("");
  });

  it("pokazuje się po cztery znaki, także w trakcie pisania", () => {
    expect(["K7QF2MXD", "K7QF2", "K7QF", ""].map(formatCode)).toEqual(["K7QF-2MXD", "K7QF-2", "K7QF", ""]);
  });
});

describe("zaproszenie", () => {
  it("udane daje komunikat, a reszta błąd do formularza", () => {
    const failed = (result: InviteResult) => inviteReply(result).error !== null;
    expect((["zaproszony", "znajomy"] as const).map(failed)).toEqual([false, false]);
    expect((["brak", "ja", "juz", "limit"] as const).map(failed)).toEqual([true, true, true, true]);
  });

  it("do przelewu można wybrać tylko przyjętych znajomych", () => {
    const list = (["znajomy", "zaproszony", "zaprasza", "dawny"] as const).map((state) => ({ id: state, name: state, state }));
    expect(friendsOnly(list).map(({ id }) => id)).toEqual(["znajomy"]);
  });
});
