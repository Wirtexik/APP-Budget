"use client";

import { useState, type ReactNode } from "react";

import { Segmented } from "@/components/glass/segmented";
import { Switch } from "@/components/glass/switch";
import { parseAmount, toGrosze, type Category, type CategoryType, type Id } from "@/lib/budget";
import { categoryStyle } from "@/lib/category-style";
import { categoryGroups, toggleCategory, withType } from "@/lib/filters";
import {
  formatGrosze,
  isDateKey,
  periodPresets,
  type HistoryQuery,
} from "@/lib/history-query";
import { cn } from "@/lib/utils";

const INPUT =
  "h-11 w-full min-w-0 rounded-2xl bg-white/60 px-3.5 text-base text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)] transition focus:bg-white/85";
const CHIP =
  "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors [&_svg]:size-4";

const TYPE_OPTIONS: { value: CategoryType | "wszystko"; label: string }[] = [
  { value: "wszystko", label: "Wszystko" },
  { value: "wydatek", label: "Wydatki" },
  { value: "przychod", label: "Przychody" },
];

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid content-start gap-2">
      <span aria-hidden className="text-sm font-medium text-ink-soft">
        {label}
      </span>
      {children}
    </div>
  );
}

// Pole kwoty: filtr zmienia się po wyjściu z pola albo Enter, nie przy każdej cyfrze.
function AmountInput({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number | null;
  onCommit: (grosze: number | null) => void;
}) {
  const shown = value === null ? "" : formatGrosze(value);
  const [seen, setSeen] = useState(shown);
  const [text, setText] = useState(shown);
  // Zmiana z zewnątrz (np. „Wyczyść”) nadpisuje pole.
  if (seen !== shown) {
    setSeen(shown);
    setText(shown);
  }

  const amount = parseAmount(text);
  const invalid = text.trim() !== "" && amount === null;

  function commit() {
    if (!invalid) onCommit(amount === null ? null : toGrosze(amount));
  }

  return (
    <input
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid}
      placeholder={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className={cn(INPUT, invalid && "shadow-[inset_0_0_0_2px_var(--danger)]")}
    />
  );
}

// Panel filtrów: każda zmiana działa od razu, bez „Zastosuj”.
export function FilterPanel({
  id,
  query,
  onChange,
  categories,
  categoryById,
  today,
}: {
  id: string;
  query: HistoryQuery;
  onChange: (query: HistoryQuery) => void;
  categories: Category[];
  categoryById: Map<Id, Category>;
  today: string;
}) {
  const setDate = (key: "from" | "to") => (value: string) =>
    onChange({ ...query, [key]: isDateKey(value) ? value : null });

  return (
    <div id={id} className="drop mt-4 grid gap-5 border-t border-ink-line pt-4 @3xl:grid-cols-2">
      <Group label="Rodzaj">
        <Segmented
          label="Rodzaj wpisów"
          options={TYPE_OPTIONS}
          value={query.type ?? "wszystko"}
          onChange={(value) =>
            onChange({
              ...query,
              ...withType(query, value === "wszystko" ? null : value, categoryById),
            })
          }
        />
        <Switch
          label="Tylko ze zleceń stałych"
          checked={query.recurring}
          onChange={(recurring) => onChange({ ...query, recurring })}
        />
      </Group>

      <Group label="Kwota w zł">
        <div className="grid grid-cols-2 gap-2 @3xl:max-w-sm">
          <AmountInput label="Od" value={query.min} onCommit={(min) => onChange({ ...query, min })} />
          <AmountInput label="Do" value={query.max} onCommit={(max) => onChange({ ...query, max })} />
        </div>
      </Group>

      <Group label="Okres">
        <div className="flex flex-wrap gap-2">
          {periodPresets(today).map(({ label, from, to }) => {
            const active = query.from === from && query.to === to;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({ ...query, from: active ? null : from, to: active ? null : to })
                }
                className={cn(CHIP, active ? "bg-ink text-white" : "bg-white/50 hover:bg-white/75")}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2 @3xl:max-w-sm">
          {(["from", "to"] as const).map((key) => (
            <input
              key={key}
              type="date"
              aria-label={key === "from" ? "Od dnia" : "Do dnia"}
              value={query[key] ?? ""}
              onChange={(e) => setDate(key)(e.target.value)}
              className={INPUT}
            />
          ))}
        </div>
      </Group>

      {categoryGroups(categories, query.type).map((group) => (
        <Group key={group.type} label={group.label}>
          <div className="flex flex-wrap gap-2">
            {group.categories.map((category) => {
              const active = query.categoryIds.includes(category.id);
              const { icon: Icon } = categoryStyle(category);
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      ...query,
                      categoryIds: toggleCategory(query.categoryIds, category.id),
                    })
                  }
                  className={cn(CHIP, active ? "bg-ink text-white" : "bg-white/50 hover:bg-white/75")}
                >
                  <Icon aria-hidden />
                  {category.name}
                </button>
              );
            })}
          </div>
        </Group>
      ))}
    </div>
  );
}
