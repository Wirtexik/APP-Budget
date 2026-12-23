import { describe, expect, it } from "vitest";

import { greeting, savedLabel, warsawDay } from "@/lib/today";

describe("polska strefa czasowa", () => {
  it("po północy w Polsce to już następny dzień, zimą i latem", () => {
    expect(warsawDay(new Date("2026-12-23T23:30:00Z"))).toBe("2026-12-24");
    expect(warsawDay(new Date("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
    expect(warsawDay(new Date("2026-12-23T22:30:00Z"))).toBe("2026-12-23");
  });

  it("wita według polskiej godziny, a nie czasu serwera", () => {
    const at = (time: string) => greeting(new Date(`2026-12-23T${time}Z`));
    expect([at("03:59"), at("04:00"), at("16:59"), at("17:00"), at("23:30")]).toEqual([
      "Dobry wieczór",
      "Dzień dobry",
      "Dzień dobry",
      "Dobry wieczór",
      "Dobry wieczór",
    ]);
  });

  it("pokazuje godzinę wpisu z tego samego dnia, a inaczej datę zapisu", () => {
    expect(savedLabel("2026-12-23T13:32:00Z", "2026-12-23")).toBe("godz. 14:32");
    expect(savedLabel("2026-12-24T09:00:00Z", "2026-12-23")).toBe("dopisano 24.12.2026");
    expect(savedLabel("", "2026-12-23")).toBe("");
  });
});
