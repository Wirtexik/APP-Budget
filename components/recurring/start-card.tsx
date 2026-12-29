"use client";

import type { CSSProperties } from "react";
import { Plus } from "lucide-react";

import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
import type { CategoryRef } from "@/lib/budget";
import { defaultValue } from "@/lib/categories";
import { cn } from "@/lib/utils";

const RACHUNKI: CategoryRef = { name: "Rachunki", type: "wydatek" };

/** To, co ma prawie każdy; reszta to jedno kliknięcie „Nowa płatność”. */
const EXAMPLES: { label: string; category: CategoryRef }[] = [
  { label: "Czynsz", category: RACHUNKI },
  { label: "Internet", category: RACHUNKI },
  { label: "Telefon", category: RACHUNKI },
  { label: "Netflix", category: { name: "Rozrywka", type: "wydatek" } },
  { label: "Siłownia", category: { name: "Zdrowie", type: "wydatek" } },
  { label: "Wypłata", category: { name: "Wynagrodzenie", type: "przychod" } },
];

/** Zamiast kosztu rocznego, dopóki nie ma żadnej płatności. */
export function StartCard({ index, wide }: { index: number; wide: boolean }) {
  const { openNewRule } = useRecurringEditor();
  return (
    <section
      data-tone="dark"
      className={cn(
        wide ? SPAN.full : SPAN.wide,
        "rise glow-card glass-accent flex min-h-[270px] flex-col justify-center rounded-[26px] p-7 text-white @max-[600px]:min-h-0 @max-[600px]:p-5"
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="max-w-xl text-[clamp(26px,3.2cqi,38px)] leading-[1.08] font-semibold tracking-[-0.03em] text-balance">
        Sprawdź, ile rocznie kosztują Cię stałe płatności
      </h2>
      <p className="mt-2.5 max-w-xl text-white/80">
        Dodaj to, co płacisz regularnie. Wpisy będą powstawać same w dniu płatności, a zbliżające
        się terminy zobaczysz też na Pulpicie.
      </p>
      <ul className="mt-5 flex flex-wrap gap-2.5">
        {EXAMPLES.map(({ label, category }) => (
          <li key={label}>
            <button
              type="button"
              onClick={() =>
                openNewRule({
                  description: label,
                  type: category.type,
                  categoryValue: defaultValue(category),
                })
              }
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-[18px] text-[15px] font-medium shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.5)] transition-colors hover:bg-white/10"
            >
              <Plus aria-hidden className="size-4" />
              {label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
