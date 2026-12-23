"use client";

import type { CSSProperties } from "react";

import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { categoryStyle } from "@/lib/category-style";
import { isOverLimit, limitLabel, type LimitStatus } from "@/lib/limits";
import { cn } from "@/lib/utils";

/** Kategoria z paskiem wykorzystania; kliknięcie otwiera zmianę limitu. */
export function LimitRow({ index, status }: { index: number; status: LimitStatus }) {
  const { openLimit } = useBudgetEditor();
  const { category, limit, used } = status;
  const { icon: Icon } = categoryStyle(category);
  const over = isOverLimit(status);

  return (
    <li>
      <button
        type="button"
        onClick={() => openLimit(status)}
        className="-mx-3 grid w-[calc(100%+24px)] cursor-pointer grid-cols-[38px_minmax(0,1fr)] items-center gap-x-3.5 rounded-2xl px-3 py-[9px] text-left transition-colors hover:bg-white/50"
      >
        <span aria-hidden className="grid size-[38px] place-items-center rounded-full bg-white">
          <Icon className="size-[18px]" />
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2.5">
            <span className="min-w-0 truncate font-medium">{category.name.trim()}</span>
            <span
              className={cn(
                "text-sm tabular-nums",
                over ? "font-semibold text-danger" : "text-ink-soft"
              )}
            >
              {limitLabel(status)}
            </span>
          </span>
          <span aria-hidden className="mt-[5px] block h-2.5 overflow-hidden rounded-[6px] bg-ink/12">
            <span
              className={cn("fill block h-full rounded-[6px]", over ? "bg-danger" : "bg-ink")}
              style={{ width: `${Math.min(100, (used / limit) * 100)}%`, "--i": index } as CSSProperties}
            />
          </span>
        </span>
        <span className="sr-only">Zmień limit</span>
      </button>
    </li>
  );
}
