import { describe, expect, it } from "vitest";

import { PALETTE, isPaletteKey, paletteColor } from "@/lib/palette";

/** Kontrast wg WCAG między dwoma kolorami hex. */
function contrast(a: string, b: string) {
  const [light, dark] = [a, b]
    .map((hex) => {
      const [r, g, b] = [1, 3, 5]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("paleta", () => {
  it("ikona jest czytelna na każdym kolorze", () => {
    for (const { hex, ink } of Object.values(PALETTE)) {
      expect(contrast(hex, ink ? "#17181c" : "#ffffff")).toBeGreaterThanOrEqual(3);
    }
  });

  it("nieznany klucz z bazy to brak koloru, a nie błąd", () => {
    expect(paletteColor("blue")).toBe(PALETTE.blue);
    for (const key of [null, undefined, "", "turkus", "toString", "__proto__", 7]) {
      expect(isPaletteKey(key)).toBe(false);
      expect(paletteColor(key)).toBeNull();
    }
  });
});
