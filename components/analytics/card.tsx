import type { CSSProperties, ReactNode } from "react";

import { Glow } from "@/components/glass/glow";
import { cn } from "@/lib/utils";

/** Jasna karta Analityki i Ustawień: tytuł, jedno zdanie i treść. */
export function Card({
  index,
  span,
  title,
  note,
  aside,
  children,
}: {
  index: number;
  /** Szerokość z `SPAN`. */
  span: string;
  title: string;
  note?: ReactNode;
  /** Po prawej stronie tytułu. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(span, "rise glow-card glass-card flex flex-col rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @max-[600px]:gap-y-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
          {note && <p className="text-sm text-ink-soft">{note}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Zamiast treści, gdy karta nie ma jeszcze z czego się policzyć: mówi, kiedy zacznie. */
export function CardHint({ children }: { children: string }) {
  return (
    <p className="m-auto max-w-[36ch] px-[18px] py-[34px] text-center text-[15px] text-balance text-ink-soft">
      {children}
    </p>
  );
}
