"use client";

import type { MouseEvent } from "react";

/**
 * Zasłona pod otwartą listą (natywny `popover`), tylko na dotyku. Bez niej dotknięcie obok
 * zamyka listę, ale przy okazji klika też to, co leży pod palcem, np. otwiera wpis. Dolny
 * pasek i menu z boku zostają odsłonięte, więc do innego widoku przechodzi się od razu.
 */
export function PopoverShield() {
  function onClick(e: MouseEvent<HTMLElement>) {
    const list = e.currentTarget.closest<HTMLElement>("[popover]");
    if (!list) return;
    // Zasłona leży pod treścią listy, ale nad jej tłem, więc łapie też odstępy między wierszami.
    const { left, right, top, bottom } = list.getBoundingClientRect();
    const inside =
      e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom;
    if (!inside) list.hidePopover();
  }

  return (
    <span
      aria-hidden
      onClick={onClick}
      className="fixed inset-x-0 top-0 bottom-[calc(var(--shell-bottom)+64px)] -z-10 hidden md:bottom-0 md:left-[calc(var(--shell-left)+var(--menu))] pointer-coarse:block"
    />
  );
}
