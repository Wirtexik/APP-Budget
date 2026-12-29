// Paleta z prototypu, wspólna dla kont, kategorii i wykresów. W bazie są tylko klucze, więc
// kolory można zmienić bez ruszania danych.

export interface PaletteColor {
  label: string;
  hex: string;
  /** Na jasnym kolorze ikona jest ciemna, nie biała. */
  ink: boolean;
}

export const PALETTE = {
  blue: { label: "Niebieski", hex: "#257de0", ink: false },
  violet: { label: "Fioletowy", hex: "#6a4ce2", ink: false },
  pink: { label: "Różowy", hex: "#ee7fac", ink: true },
  red: { label: "Czerwony", hex: "#ec4647", ink: false },
  orange: { label: "Pomarańczowy", hex: "#f47230", ink: true },
  yellow: { label: "Żółty", hex: "#f2a600", ink: true },
  mint: { label: "Miętowy", hex: "#00b894", ink: true },
  green: { label: "Zielony", hex: "#008a17", ink: false },
} satisfies Record<string, PaletteColor>;

export type PaletteKey = keyof typeof PALETTE;

export const isPaletteKey = (key: unknown): key is PaletteKey =>
  typeof key === "string" && Object.hasOwn(PALETTE, key);

/** Kolor zapisany w bazie; null, gdy go nie wybrano albo nie ma go już w palecie. */
export const paletteColor = (key: unknown): PaletteColor | null =>
  isPaletteKey(key) ? PALETTE[key] : null;
