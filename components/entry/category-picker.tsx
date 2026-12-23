"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { SHEET_INPUT } from "@/components/glass/field";
import type { Category, CategoryType } from "@/lib/budget";
import { buildCategoryOptions } from "@/lib/categories";
import { categoryStyle } from "@/lib/category-style";
import { MAX_CATEGORY_NAME, newCategoryName, newCategoryValue } from "@/lib/entry-input";
import { cn } from "@/lib/utils";

const CHIP =
  "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[15px] font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0";
const chipColor = (active: boolean) =>
  active ? "bg-ink text-white" : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5";

// Kategorie jednego typu jako przyciski, na końcu „Nowa” – nazwę wpisuje się
// na miejscu, a kategoria powstaje razem z wpisem.
export function CategoryPicker({
  categories,
  type,
  value,
  onChange,
  disabled,
}: {
  categories: Category[];
  type: CategoryType;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
}) {
  const typedName = value === null ? null : newCategoryName(value);
  const [adding, setAdding] = useState(typedName !== null);
  const { defaults, own } = buildCategoryOptions(categories, type);

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">Kategoria</legend>
      <div className="flex flex-wrap gap-2">
        {[...own, ...defaults].map((option) => {
          const active = !adding && option.value === value;
          const { icon: Icon } = categoryStyle({ name: option.label, type });
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setAdding(false);
                onChange(option.value);
              }}
              className={cn(CHIP, "max-w-full", chipColor(active))}
            >
              <Icon aria-hidden />
              <span className="truncate">{option.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding);
            onChange(null);
          }}
          className={cn(CHIP, chipColor(adding))}
        >
          <Plus aria-hidden />
          Nowa
        </button>
      </div>
      {adding && (
        <input
          autoFocus
          aria-label="Nazwa nowej kategorii"
          placeholder="Nazwa nowej kategorii"
          maxLength={MAX_CATEGORY_NAME}
          value={typedName ?? ""}
          onChange={(e) => onChange(newCategoryValue(e.target.value))}
          className={cn(SHEET_INPUT, "drop")}
        />
      )}
    </fieldset>
  );
}
