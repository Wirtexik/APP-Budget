"use client";

// Animacja startowa zaraz po zalogowaniu. Trwa w poprzek zmiany adresu
// (/login → /pulpit), więc jej stan żyje w module, a nie w komponencie:
//   1. LoginForm woła `beginStart` – StartOverlay (w głównym układzie) zasłania
//      ekran, a logo przejeżdża z karty logowania na środek;
//   2. powłoka po zamontowaniu woła `revealShell` – logo leci do rogu, a koło
//      odsłania aplikację;
//   3. `endStart` sprząta.
// Otwarcie aplikacji z aktywną sesją nie przechodzi przez krok 1, więc nie ma
// wtedy żadnej animacji.

import { useSyncExternalStore } from "react";

/** Jak długo logo z nazwą stoi na środku, zanim ruszy do rogu. */
const HOLD_MS = 1150;
/** Gdy nowy widok się nie pojawi (np. błąd sieci), zasłona sama znika. */
const GIVE_UP_MS = 12_000;

interface StartState {
  /** Położenie logo na karcie logowania. */
  from: DOMRect;
  /** Spełnia się, gdy logo może ruszyć do rogu. */
  held: Promise<void>;
  release: () => void;
  skipped: boolean;
  running: Animation[];
  timers: number[];
}

let state: StartState | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const currentStart = () => state;

export const useStart = () => useSyncExternalStore(subscribe, currentStart, () => null);

export function beginStart(from: DOMRect) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  endStart();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  state = {
    from,
    held,
    release,
    skipped: false,
    running: [],
    timers: [window.setTimeout(release, HOLD_MS), window.setTimeout(endStart, GIVE_UP_MS)],
  };
  notify();
}

/** Animacja należąca do startu: „pomiń” od razu ją kończy, `endStart` usuwa. */
export function play(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  const animation = element.animate(frames, { fill: "both", ...options });
  state?.running.push(animation);
  if (state?.skipped) animation.finish();
  return animation;
}

export function skipStart() {
  if (!state) return;
  state.skipped = true;
  state.release();
  state.running.forEach((animation) => animation.finish());
}

export function endStart() {
  if (!state) return;
  state.timers.forEach((id) => window.clearTimeout(id));
  state.running.forEach((animation) => animation.cancel());
  state = null;
  notify();
}
