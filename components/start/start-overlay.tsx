"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

import { LogoMark } from "@/components/glass/logo-mark";
import { play, skipStart, useStart } from "@/components/start/start-store";

const SOFT = "cubic-bezier(.3,.9,.2,1)";

const center = (rect: DOMRect) => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});

// Ciemna zasłona z logo. Stoi w głównym układzie, bo musi przetrwać przejście
// z /login do aplikacji. Lot do rogu uruchamia już powłoka (reveal-shell.ts),
// która odnajduje logo po `data-start-logo`.
export function StartOverlay() {
  const start = useStart();
  const night = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!start || !night.current || !mark.current || !name.current) return;
    const from = center(start.from);
    const to = center(mark.current.getBoundingClientRect());

    play(night.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
    play(
      mark.current,
      [
        { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(.6)` },
        { transform: "none" },
      ],
      { duration: 800, easing: SOFT }
    );
    play(
      name.current,
      [
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 600, delay: 260, easing: SOFT }
    );
  }, [start]);

  useEffect(() => {
    if (!start) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skipStart();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [start]);

  if (!start) return null;

  return (
    <div
      data-ui="glass"
      aria-hidden
      className="fixed inset-0 z-40 grid place-items-center"
      onPointerDown={skipStart}
    >
      <div ref={night} className="night absolute inset-0" />
      <div className="relative grid place-items-center gap-[18px] text-white">
        {/* Dwie warstwy: osobne tempo w poziomie i w pionie daje lot po łuku. */}
        <span data-start-logo="x" className="block">
          <span data-start-logo="y" className="block">
            <span ref={mark} className="block">
              <LogoMark className="block size-16" />
            </span>
          </span>
        </span>
        <b ref={name} data-start-name className="text-[19px] font-medium">
          Budżet
        </b>
      </div>
    </div>
  );
}
