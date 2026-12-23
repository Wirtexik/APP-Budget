"use client";

import type { PointerEvent, ReactNode } from "react";

/** Jasny blask karty; idzie za kursorem wewnątrz <GlowArea>. */
export const Glow = () => <span aria-hidden data-glow className="glow" />;

/** Prowadzi blask kart w środku: element z klasą `glow-card`, a w nim <Glow />. */
export function GlowArea({ className, children }: { className?: string; children: ReactNode }) {
  function follow(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !(e.target instanceof Element)) return;
    const card = e.target.closest<HTMLElement>(".glow-card");
    const glow = card?.querySelector<HTMLElement>(":scope > [data-glow]");
    if (!card || !glow) return;
    const { left, top } = card.getBoundingClientRect();
    // Zmienne na samym blasku, a nie na karcie: inaczej przeglądarka liczyłaby
    // przy każdym ruchu myszy style wszystkich elementów karty.
    glow.style.setProperty("--x", `${e.clientX - left}px`);
    glow.style.setProperty("--y", `${e.clientY - top}px`);
  }

  return (
    <div onPointerMove={follow} className={className}>
      {children}
    </div>
  );
}
