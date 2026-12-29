import { describe, expect, it } from "vitest";

import { parseLimitInput } from "@/lib/limit-input";

const error = (raw: unknown) => {
  const result = parseLimitInput(raw);
  return result.ok ? null : result.error;
};

describe("parseLimitInput", () => {
  it("przyjmuje kwotę i kategorię, także nową", () => {
    expect(parseLimitInput({ amount: "1 800,50", categoryValue: "default:wydatek:Jedzenie" })).toEqual({
      ok: true,
      value: { limit: 1800.5, categoryValue: "default:wydatek:Jedzenie" },
    });
    expect(error({ amount: "300", categoryValue: "nowa:Ogród" })).toBeNull();
  });

  it("odrzuca błędne i podrobione dane", () => {
    expect(error({ amount: "0", categoryValue: "default:wydatek:Jedzenie" })).toMatch(/kwotę/);
    expect(error({ amount: "-5", categoryValue: "default:wydatek:Jedzenie" })).toMatch(/kwotę/);
    expect(error({ amount: 300, categoryValue: "default:wydatek:Jedzenie" })).toMatch(/kwotę/);
    expect(error({ amount: "300", categoryValue: null })).toBe("Wybierz kategorię.");
    expect(error({ amount: "300", categoryValue: "nowa: " })).toBe("Podaj nazwę kategorii.");
    expect([null, "tekst", 5, []].map((raw) => parseLimitInput(raw).ok)).toEqual([false, false, false, false]);
  });
});
