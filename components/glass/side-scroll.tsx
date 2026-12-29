"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Tyle zostaje za ostatnim elementem, żeby zmieściła się jego obwódka. */
const MARGIN = 4;

/**
 * Treść szersza niż karta, przewijana w bok na telefonie. Zaczyna od elementu z atrybutem
 * `data-scroll-end`: stoi on przy prawym brzegu, a wcześniejsze są po lewej. Przewijanie
 * włącza `className` (razem z `relative` albo `absolute`), więc na komputerze to zwykły blok.
 */
export function SideScroll({
  view,
  className,
  children,
}: {
  /** Co pokazuje treść, np. rok. Po zmianie przewija się od nowa. */
  view: string;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    // Obserwator woła też na starcie, a potem np. po obróceniu telefonu.
    const observer = new ResizeObserver(() => {
      const end = box.querySelector<HTMLElement>("[data-scroll-end]");
      if (!end) return;
      // Nie `getBoundingClientRect`: karta właśnie wjeżdża, więc jest chwilowo przeskalowana.
      let right = end.offsetWidth;
      for (let el: Element | null = end; el instanceof HTMLElement && el !== box; el = el.offsetParent) {
        right += el.offsetLeft;
      }
      box.scrollLeft = right + MARGIN - box.clientWidth;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [view]);

  return (
    <div ref={ref} data-side-scroll className={className}>
      {children}
    </div>
  );
}
