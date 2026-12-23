"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { sheetChip } from "@/components/glass/chip";
import { SHEET_INPUT } from "@/components/glass/field";
import type { Category, CategoryType } from "@/lib/budget";
import { buildCategoryOptions } from "@/lib/categories";
import { categoryStyle } from "@/lib/category-style";
import { MAX_CATEGORY_NAME, newCategoryName, newCategoryValue } from "@/lib/entry-input";
import { cn } from "@/lib/utils";

// Kategorie jednego typu jako przyciski, na końcu „Nowa” – nazwę wpisuje się
// na miejscu, a kategoria powstaje razem z wpisem.
export function CategoryPicker({
  categories,
  type,
  value,
  without,
  onChange,
  disabled,
}: {
  categories: Category[];
  type: CategoryType;
  value: string | null;
  /** Kategorie, których tu nie pokazujemy (wartości z lib/categories.ts). */
  without?: ReadonlySet<string>;
  onChange: (value: string | null) => void;
  disabled: boolean;
}) {
  const typedName = value === null ? null : newCategoryName(value);
  const [adding, setAdding] = useState(typedName !== null);
  const { defaults, own } = buildCategoryOptions(categories, type);
  const options = [...own, ...defaults].filter((option) => !without?.has(option.value));

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">Kategoria</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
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
              className={sheetChip(active)}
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
          className={sheetChip(adding)}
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
