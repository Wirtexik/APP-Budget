import type { ReactNode } from "react";

import { RisingTitle } from "@/components/glass/rising-title";

/** Nagłówek widoku: tytuł, jedno zdanie i przyciski po prawej. */
export function ViewHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="rise mb-5 flex flex-wrap items-end justify-between gap-3.5">
      <div>
        <RisingTitle>{title}</RisingTitle>
        <p className="mt-1.5 text-[15px] text-ink-soft">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </header>
  );
}
