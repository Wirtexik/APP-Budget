"use client";

import { useState, type ReactNode } from "react";

import { Segmented } from "@/components/glass/segmented";
import { Switch } from "@/components/glass/switch";
import { accountStyle } from "@/lib/account-style";
import { accountChoices, type Account } from "@/lib/accounts";
import { parseAmount, toGrosze, type Category, type CategoryType, type Id } from "@/lib/budget";
import { isSaving } from "@/lib/categories";
import { categoryLook } from "@/lib/category-style";
import { categoryGroups, toggleCategory, withType } from "@/lib/filters";
import {
  formatGrosze,
  isDateKey,
  onlyTransfers,
  periodPresets,
  type HistoryQuery,
} from "@/lib/history-query";
import { cn } from "@/lib/utils";

const INPUT =
  "h-11 w-full min-w-0 rounded-2xl bg-white/60 px-3.5 text-base text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)] transition focus:bg-white/85";
const CHIP =
  "hit-44 inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors @max-[600px]:h-auto @max-[600px]:min-h-9 @max-[600px]:max-w-full @max-[600px]:py-1.5 @max-[600px]:text-left @max-[600px]:wrap-anywhere @max-[600px]:whitespace-normal [&_svg]:size-4 [&_svg]:shrink-0";

const chipColor = (active: boolean) =>
  active ? "bg-ink text-white" : "bg-white/50 hover:bg-white/75";

type Kind = CategoryType | "wszystko" | "transfer";

const KIND_OPTIONS: { value: Kind; label: string }[] = [
  { value: "wszystko", label: "Wszystko" },
  { value: "wydatek", label: "Wydatki" },
  { value: "przychod", label: "Przychody" },
  { value: "transfer", label: "Transfery" },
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
  accounts,
  today,
}: {
  id: string;
  query: HistoryQuery;
  onChange: (query: HistoryQuery) => void;
  categories: Category[];
  categoryById: Map<Id, Category>;
  accounts: Account[];
  today: string;
}) {
  const setDate = (key: "from" | "to") => (value: string) =>
    onChange({ ...query, [key]: isDateKey(value) ? value : null });

  function setKind(kind: Kind) {
    if (kind === "transfer") return onChange(onlyTransfers(query));
    const type = kind === "wszystko" ? null : kind;
    onChange({ ...query, ...withType(query, type, categoryById), transfersOnly: false });
  }

  const choices = accountChoices(accounts, query.accountId);
  // Transfery nie mają kategorii ani zleceń, a skarbonka nie jest wydatkiem ani przychodem.
  const groups = query.transfersOnly
    ? []
    : categoryGroups(
        query.type ? categories.filter((c) => !isSaving(c)) : categories,
        query.type
      );

  return (
    <div id={id} className="drop mt-4 grid grid-cols-1 gap-5 border-t border-ink-line pt-4 @3xl:grid-cols-2">
      <Group label="Rodzaj">
        <Segmented
          label="Rodzaj wpisów"
          options={KIND_OPTIONS}
          value={query.transfersOnly ? "transfer" : (query.type ?? "wszystko")}
          onChange={setKind}
          className="@max-[600px]:[&>button]:flex-auto @max-[600px]:[&>button]:px-1 @max-[600px]:[&>button]:text-[13px]"
        />
        {!query.transfersOnly && (
          <Switch
            label="Tylko ze zleceń stałych"
            checked={query.recurring}
            onChange={(recurring) => onChange({ ...query, recurring })}
          />
        )}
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
                className={cn(CHIP, chipColor(active))}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2 @3xl:max-w-sm">
          {(["from", "to"] as const).map((key) => (
            <label key={key} className="grid min-w-0 gap-1">
              {/* iPhone zostawia puste pole daty bez żadnego tekstu. */}
              <span className="hidden text-[13px] text-ink-soft pointer-coarse:block">
                {key === "from" ? "Od dnia" : "Do dnia"}
              </span>
              <input
                type="date"
                aria-label={key === "from" ? "Od dnia" : "Do dnia"}
                value={query[key] ?? ""}
                onChange={(e) => setDate(key)(e.target.value)}
                className={INPUT}
              />
            </label>
          ))}
        </div>
      </Group>

      {choices.length > 1 && (
        <Group label="Konto">
          <div className="flex flex-wrap gap-2">
            {choices.map((account) => {
              const active = query.accountId === account.id;
              const { icon: Icon } = accountStyle(account);
              return (
                <button
                  key={account.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ ...query, accountId: active ? null : account.id })}
                  className={cn(CHIP, chipColor(active))}
                >
                  <Icon aria-hidden />
                  {account.name}
                </button>
              );
            })}
          </div>
        </Group>
      )}

      {groups.map((group) => (
        <Group key={group.type} label={group.label}>
          <div className="flex flex-wrap gap-2">
            {group.categories.map((category) => {
              const active = query.categoryIds.includes(category.id);
              const { icon: Icon } = categoryLook(category);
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
                  className={cn(CHIP, chipColor(active))}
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
