"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ListFilter, Search, X } from "lucide-react";

import { glassButton } from "@/components/glass/button";
import { PillSelect } from "@/components/glass/pill-select";
import { Switch } from "@/components/glass/switch";
import { FilterPanel } from "@/components/transactions/filter-panel";
import { findAccount, type Account } from "@/lib/accounts";
import { formatDate, type Category, type Id } from "@/lib/budget";
import { SORT_OPTIONS, type SortKey } from "@/lib/filters";
import {
  EMPTY_QUERY,
  filterCount,
  formatGrosze,
  isNarrowed,
  periodPresets,
  type HistoryQuery,
} from "@/lib/history-query";
import { cn } from "@/lib/utils";

const SEARCH_DELAY_MS = 250;

interface ActiveFilter {
  key: string;
  label: string;
  without: HistoryQuery;
}

// Włączone filtry jako „pigułki”, żeby było je widać przy zwiniętym panelu.
function activeFilters(
  query: HistoryQuery,
  categoryById: Map<Id, Category>,
  accounts: Account[],
  today: string
): ActiveFilter[] {
  const list: ActiveFilter[] = [];
  if (query.type) {
    const label = query.type === "wydatek" ? "Wydatki" : "Przychody";
    list.push({ key: "typ", label, without: { ...query, type: null } });
  }
  if (query.transfersOnly) {
    list.push({ key: "typ", label: "Transfery", without: { ...query, transfersOnly: false } });
  }
  const account = query.accountId && findAccount(accounts, query.accountId);
  if (account) {
    list.push({ key: "konto", label: account.name, without: { ...query, accountId: null } });
  }
  if (query.recurring) {
    list.push({ key: "stale", label: "Zlecenia stałe", without: { ...query, recurring: false } });
  }
  if (query.from || query.to) {
    const preset = periodPresets(today).find((p) => p.from === query.from && p.to === query.to);
    const label =
      preset?.label ??
      [query.from && `od ${formatDate(query.from)}`, query.to && `do ${formatDate(query.to)}`]
        .filter(Boolean)
        .join(" ");
    list.push({ key: "okres", label, without: { ...query, from: null, to: null } });
  }
  if (query.min !== null || query.max !== null) {
    const label = [
      query.min !== null && `od ${formatGrosze(query.min)}`,
      query.max !== null && `do ${formatGrosze(query.max)}`,
    ]
      .filter(Boolean)
      .join(" ");
    list.push({ key: "kwota", label: `${label} zł`, without: { ...query, min: null, max: null } });
  }
  for (const id of query.categoryIds) {
    const category = categoryById.get(id);
    if (!category) continue;
    list.push({
      key: id,
      label: category.name,
      without: { ...query, categoryIds: query.categoryIds.filter((c) => c !== id) },
    });
  }
  return list;
}

export function HistoryToolbar({
  query,
  onChange,
  categories,
  categoryById,
  accounts,
  merging,
  onMergingChange,
  today,
}: {
  query: HistoryQuery;
  onChange: (query: HistoryQuery) => void;
  categories: Category[];
  categoryById: Map<Id, Category>;
  accounts: Account[];
  merging: boolean;
  onMergingChange: (merging: boolean) => void;
  today: string;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);

  // Pole trzyma własny tekst, a adres (i wyniki) podąża za nim z opóźnieniem.
  // Wartość z adresu wraca do pola tylko wtedy, gdy nikt w nim nie pisze –
  // inaczej spóźniona odpowiedź zjadałaby litery.
  const [text, setText] = useState(query.query);
  const [seen, setSeen] = useState(query.query);
  const [typing, setTyping] = useState(false);
  if (!typing && seen !== query.query) {
    setSeen(query.query);
    setText(query.query);
  }

  const latest = useRef({ query, onChange });
  useEffect(() => {
    latest.current = { query, onChange };
  });
  useEffect(() => {
    if (!typing) return;
    const timer = window.setTimeout(() => {
      const { query: current, onChange: change } = latest.current;
      if (text.trim() !== current.query) change({ ...current, query: text.trim() });
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, typing]);

  function finishTyping() {
    setTyping(false);
    setSeen(text.trim());
    if (text.trim() !== query.query) onChange({ ...query, query: text.trim() });
  }

  function clearSearch() {
    setText("");
    setSeen("");
    onChange({ ...query, query: "" });
  }

  function clearAll() {
    setText("");
    setSeen("");
    onChange({ ...EMPTY_QUERY, sort: query.sort });
  }

  const count = filterCount(query);
  const active = activeFilters(query, categoryById, accounts, today);

  return (
    <section
      aria-label="Szukanie i filtry"
      className="glass-card relative z-10 rounded-[26px] p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div role="search" className="relative min-w-0 basis-full @3xl:flex-1 @3xl:basis-0">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-soft"
          />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            aria-label="Szukaj w opisach i kategoriach"
            placeholder="Szukaj, np. kawa albo jedzenie"
            autoComplete="off"
            value={text}
            onFocus={() => setTyping(true)}
            onBlur={finishTyping}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="peer h-11 w-full rounded-full bg-white/60 pr-12 pl-11 text-base text-ink @max-[600px]:placeholder-shown:pr-3 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)] transition placeholder:text-ink-soft focus:bg-white/85 @max-[600px]:placeholder:text-transparent"
          />
          {/* Pełna podpowiedź nie mieści się na telefonie. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-11 hidden items-center text-ink-soft @max-[600px]:peer-placeholder-shown:flex"
          >
            np. kawa albo jedzenie
          </span>
          {text && (
            <button
              type="button"
              aria-label="Wyczyść wyszukiwanie"
              onClick={clearSearch}
              className="absolute top-0 right-0 grid size-11 cursor-pointer place-items-center rounded-full text-ink-soft hover:text-ink"
            >
              <X aria-hidden className="size-[18px]" />
            </button>
          )}
        </div>

        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          className={cn(glassButton({ tone: "light" }), "@max-[600px]:px-3.5")}
        >
          <ListFilter aria-hidden />
          Filtry
          {count > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-semibold text-white">
              {count}
            </span>
          )}
        </button>

        {/* Na najwęższych telefonach kolejność ma osobny rząd, a przełącznik stoi obok „Filtry”. */}
        <PillSelect
          aria-label="Kolejność"
          className="min-w-40 flex-1 sm:flex-none @max-[600px]:min-w-[196px] @max-[360px]:order-last @max-[360px]:basis-full @max-[600px]:[&_select]:pr-9 @max-[600px]:[&_select]:pl-3.5"
          value={query.sort ?? "date_desc"}
          onChange={(e) => {
            const sort = e.target.value as SortKey;
            onChange({ ...query, sort: sort === "date_desc" ? null : sort });
          }}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </PillSelect>

        <Switch label="Łącz takie same" checked={merging} onChange={onMergingChange} />
      </div>

      {open && (
        <FilterPanel
          id={panelId}
          query={query}
          onChange={onChange}
          categories={categories}
          categoryById={categoryById}
          accounts={accounts}
          today={today}
        />
      )}

      {(active.length > 0 || isNarrowed(query)) && (
        <ul aria-label="Włączone filtry" className="mt-3 flex flex-wrap items-center gap-2">
          {active.map((filter) => (
            <li key={filter.key}>
              <button
                type="button"
                aria-label={`Usuń filtr: ${filter.label}`}
                onClick={() => onChange(filter.without)}
                className="hit-44 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-ink pr-2.5 pl-3.5 text-sm font-medium text-white @max-[600px]:h-auto @max-[600px]:min-h-9 @max-[600px]:max-w-full @max-[600px]:rounded-2xl @max-[600px]:py-1 @max-[600px]:text-left @max-[600px]:wrap-anywhere"
              >
                {filter.label}
                <X aria-hidden className="size-3.5 shrink-0" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={clearAll}
              className="hit-44 h-8 cursor-pointer rounded-full px-2 text-sm font-medium underline-offset-4 hover:underline"
            >
              Wyczyść wszystko
            </button>
          </li>
        </ul>
      )}
    </section>
  );
}
