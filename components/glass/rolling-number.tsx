import type { CSSProperties } from "react";

const isDigit = (char: string) => char >= "0" && char <= "9";

/**
 * Liczba, której cyfry wjeżdżają jak w liczniku (`.reel` w app/glass.css),
 * a po zmianie kwoty dojeżdżają do nowej wartości. Czytnik ekranu dostaje
 * zwykły tekst.
 */
export function RollingNumber({ value }: { value: string }) {
  const chars = [...value];
  return (
    <span className="reels">
      <span className="sr-only">{value}</span>
      {chars.map((char, i) => {
        // Klucz od końca: po zmianie „980” na „1 020” jedności zostają jednościami.
        const key = chars.length - i;
        return isDigit(char) ? (
          <span
            key={key}
            aria-hidden
            className="reel"
            style={{ "--n": char, "--i": i } as CSSProperties}
          />
        ) : (
          <span key={key} aria-hidden className="whitespace-pre">
            {char}
          </span>
        );
      })}
    </span>
  );
}
