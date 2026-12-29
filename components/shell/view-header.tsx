import type { ReactNode } from "react";

import { RisingTitle } from "@/components/glass/rising-title";
import { HeaderButtons } from "@/components/shell/header-buttons";

/**
 * Nagłówek widoku: tytuł, jedno zdanie i przyciski po prawej. Na telefonie obok tytułu stoją
 * szukanie i dzwonek, a przyciski widoku są pod opisem. Odstęp mają wtedy same przyciski,
 * więc bez nich (np. „Dodaj wpis” jest w dolnym pasku) nie zostaje pusty wiersz.
 */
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
    <header className="rise mb-5 flex flex-wrap items-end justify-between gap-3.5 max-md:mb-4 max-md:gap-0">
      <div className="max-md:w-full">
        <div className="max-md:flex max-md:items-start max-md:justify-between max-md:gap-3">
          <div className="max-md:min-w-0 max-md:pt-1.5">
            <RisingTitle>{title}</RisingTitle>
          </div>
          <HeaderButtons />
        </div>
        <p className="mt-1.5 text-[15px] text-ink-soft max-md:leading-snug">{description}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap gap-2.5 max-md:w-full max-md:gap-y-0 max-md:*:mt-2.5">{actions}</div>
      )}
    </header>
  );
}
