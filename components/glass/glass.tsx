/**
 * Szklane tło elementu (opis działania w app/glass.css). Rodzic potrzebuje
 * `relative isolate` i zaokrąglenia; `anchor` mówi, gdzie leży na ekranie.
 */
export function Glass({ anchor }: { anchor: "panel" | "side" | "dock" | "center" }) {
  return <i aria-hidden className="glass" data-anchor={anchor} />;
}
