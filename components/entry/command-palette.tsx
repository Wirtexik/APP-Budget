"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, PencilLine, Search, type LucideIcon } from "lucide-react";

import { TOUCH_WRAP } from "@/components/glass/grid";
import { ViewIcon } from "@/components/shell/view-icon";
import { findAccount } from "@/lib/accounts";
import { formatDate, type CategoryType } from "@/lib/budget";
import { PIGGY_DEPOSIT, defaultValue, labelForValue } from "@/lib/categories";
import type { EntryFormValues } from "@/lib/entry-input";
import type { EntryDictionary } from "@/lib/entry-memory";
import { normalizeText } from "@/lib/filters";
import { EMPTY_QUERY, formatGrosze, historyParams } from "@/lib/history-query";
import { money, signedMoney } from "@/lib/money";
import { VIEWS, viewHref, type ViewId } from "@/lib/navigation";
import { parseQuickEntry, type QuickEntry } from "@/lib/quick-entry";
import { useKeyboardInset } from "@/lib/hooks/use-keyboard-inset";
import { cn } from "@/lib/utils";

interface Item {
  key: string;
  icon: LucideIcon | ViewId;
  title: string;
  hint: string;
  amount?: string;
  run: () => void;
}


const toValues = (entry: QuickEntry): EntryFormValues => ({
  amount: formatGrosze(entry.amount),
  type: entry.type,
  categoryValue: entry.categoryValue,
  accountId: entry.accountId,
  date: entry.date,
  description: entry.description,
});

const sign = (type: CategoryType) => (type === "przychod" ? 1 : -1);

// Ctrl K: tekst z kwotą to gotowy wpis, bez kwoty – przejście do widoku albo
// szukanie w Transakcjach. Fokus zostaje w polu, a strzałki zmieniają wybór.
export function CommandPalette({
  dictionary,
  today,
  onSave,
  onEdit,
  onClose,
}: {
  dictionary: EntryDictionary;
  today: string;
  onSave: (values: EntryFormValues) => void;
  onEdit: (values: EntryFormValues) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const listId = useId();
  const keyboard = useKeyboardInset();
  const [text, setText] = useState("");
  const [selected, setSelected] = useState(0);

  const items = useMemo(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };
    const list: Item[] = [];
    const entry = parseQuickEntry(text, today, dictionary);
    if (entry) {
      const values = toValues(entry);
      const category = entry.categoryValue
        ? labelForValue(entry.categoryValue, dictionary.categories)
        : null;
      const title = entry.description || category || "Wpis bez opisu";
      // Skarbonka to odłożone pieniądze, a nie wydatek, więc kwota jest bez znaku.
      const amount =
        entry.categoryValue === defaultValue(PIGGY_DEPOSIT)
          ? money(entry.amount)
          : signedMoney(sign(entry.type) * entry.amount);
      // Konto pokazujemy tylko wtedy, gdy padło w tekście; bez niego jest główne.
      const account = entry.accountId && findAccount(dictionary.accounts, entry.accountId)?.name;
      const day = entry.date === today ? "dziś" : formatDate(entry.date);
      const hint = [category ?? "Wybierz kategorię", account, day].filter(Boolean).join(" · ");
      if (category) {
        list.push({
          key: "zapisz",
          icon: Check,
          title: `Dodaj: ${title}`,
          hint,
          amount,
          run: () => onSave(values),
        });
      }
      list.push({
        key: "popraw",
        icon: PencilLine,
        title: category ? "Popraw przed zapisem" : `Dodaj: ${title}`,
        hint: category ? "Otwórz formularz z tymi danymi" : hint,
        amount: category ? undefined : amount,
        run: () => onEdit(values),
      });
    }

    const query = normalizeText(text);
    if (!entry) {
      for (const view of VIEWS) {
        const names = normalizeText(view.label).split(/\s+/);
        if (query && !names.some((name) => name.startsWith(query))) continue;
        list.push({
          key: view.id,
          icon: view.id,
          title: view.label,
          hint: view.description,
          run: go(viewHref(view)),
        });
      }
    }
    if (query) {
      const search = historyParams({ ...EMPTY_QUERY, query: text.trim() });
      list.push({
        key: "szukaj",
        icon: Search,
        title: `Szukaj „${text.trim()}”`,
        hint: "W opisach i kategoriach Transakcji",
        run: go(`/transakcje?${search}`),
      });
    }
    return list;
  }, [text, today, dictionary, onSave, onEdit, onClose, router]);

  const active = Math.min(selected, items.length - 1);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setSelected((active + step + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[active]?.run();
    }
  }

  return (
    <div
      className="flex max-h-[70dvh] flex-col"
      // Klawiatura telefonu nie może zasłonić końca listy.
      style={
        keyboard
          ? { maxHeight: `min(70dvh, calc(100dvh - ${keyboard}px - 2 * var(--shell-top)))` }
          : undefined
      }
    >
      <div className="flex items-center gap-3 border-b border-ink-line px-5">
        <Search aria-hidden className="size-[18px] shrink-0 text-ink-soft" />
        <span className="relative min-w-0 flex-1">
          <input
            data-autofocus
            data-bare
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={items[active] ? `${listId}-${items[active].key}` : undefined}
            aria-label="Wpis albo nazwa widoku"
            autoComplete="off"
            placeholder="np. kawa 14,50 wczoraj albo obiad 38 gotówką"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSelected(0);
            }}
            onKeyDown={onKeyDown}
            className="peer h-16 w-full min-w-0 bg-transparent text-lg placeholder:text-ink-soft max-md:placeholder:text-transparent"
          />
          {/* Pełna podpowiedź nie mieści się na telefonie, a uciętej nie da się przewinąć. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 hidden items-center text-lg text-ink-soft max-md:peer-placeholder-shown:flex"
          >
            np. kawa 14,50 wczoraj
          </span>
        </span>
      </div>
      <ul id={listId} role="listbox" aria-label="Propozycje" className="overflow-y-auto overscroll-contain p-2.5">
        {items.map((item, i) => {
          const Icon = typeof item.icon === "string" ? null : item.icon;
          return (
            <li
              key={item.key}
              id={`${listId}-${item.key}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setSelected(i)}
              onClick={item.run}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2",
                i === active && "bg-ink/7"
              )}
            >
              <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] [&_svg]:size-[18px]">
                {Icon ? <Icon /> : <ViewIcon id={item.icon as ViewId} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate font-medium", TOUCH_WRAP)}>{item.title}</span>
                <span className={cn("block truncate text-[13px] text-ink-soft", TOUCH_WRAP)}>
                  {item.hint}
                </span>
              </span>
              {item.amount && (
                <span className="font-semibold whitespace-nowrap tabular-nums">{item.amount}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
