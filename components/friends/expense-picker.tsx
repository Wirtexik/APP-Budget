"use client";

import { useEffect, useState, type ReactNode } from "react";

import { SHEET_INPUT } from "@/components/glass/field";
import type { Id } from "@/lib/budget";
import type { FriendTransfer } from "@/lib/friend-transfers";
import { money } from "@/lib/money";
import { longDate } from "@/lib/piggy-bank";
import type { RefundOffer, RefundableExpense } from "@/lib/refunds";

const SEARCH_DELAY_MS = 250;

/** Wydatek, za który jest zwrot, albo świadomie „przychod”. */
export type RefundChoice = Id | "przychod";

function Option({
  checked,
  onPick,
  children,
}: {
  checked: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-white px-3.5 py-2 shadow-[inset_0_0_0_1px_var(--ink-line)] has-checked:shadow-[inset_0_0_0_2px_var(--ink)]">
        <input
          type="radio"
          name="wydatek"
          checked={checked}
          onChange={onPick}
          className="size-[18px] shrink-0 cursor-pointer accent-ink"
        />
        {children}
      </label>
    </li>
  );
}

async function fetchOffer(transferId: Id, query: string): Promise<RefundOffer | null> {
  try {
    const params = new URLSearchParams({ przelew: transferId, q: query });
    const response = await fetch(`/znajomi/wydatki?${params}`);
    return response.ok ? ((await response.json()) as RefundOffer) : null;
  } catch {
    return null;
  }
}

/**
 * Za co to zwrot. Wydatek z prośby jest wybrany od razu, gdy pasuje dokładnie jeden;
 * w innym razie wybiera użytkownik.
 */
export function ExpensePicker({
  transfer,
  today,
  value,
  disabled,
  onChange,
  onSuggest,
}: {
  transfer: FriendTransfer;
  today: string;
  value: RefundChoice | null;
  disabled: boolean;
  onChange: (choice: RefundChoice) => void;
  /** Podpowiedź; nie zmienia wyboru, który użytkownik już zrobił. */
  onSuggest: (id: Id) => void;
}) {
  const [query, setQuery] = useState("");
  const [offer, setOffer] = useState<RefundOffer | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<RefundableExpense | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      () =>
        void fetchOffer(transfer.id, query).then((loaded) => {
          if (cancelled) return;
          setFailed(loaded === null);
          setOffer(loaded);
          const match = loaded?.expenses.find(({ id }) => id === loaded.matched);
          if (!match) return;
          setChosen((current) => current ?? match);
          onSuggest(match.id);
        }),
      query ? SEARCH_DELAY_MS : 0
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [transfer.id, query, onSuggest]);

  const found = offer?.expenses ?? [];
  // Wybrany wydatek widać zawsze, nawet gdy nie pasuje do nowego szukania.
  const kept = chosen && chosen.id === value && !found.some(({ id }) => id === chosen.id);
  const shown = kept ? [chosen, ...found] : found;

  const status = failed
    ? "Nie udało się wczytać wydatków. Spróbuj wyszukać jeszcze raz."
    : offer === null
      ? "Wczytywanie…"
      : found.length > 0
        ? null
        : query.trim()
          ? "Żaden pasujący wydatek nie jest tak duży jak ten zwrot."
          : `Nie masz wydatku na co najmniej ${money(transfer.amount)}.`;

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-2 text-[15px] font-medium">Za który wydatek to zwrot?</legend>
      <input
        type="text"
        inputMode="search"
        aria-label="Szukaj w swoich wydatkach"
        placeholder="Szukaj w swoich wydatkach"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // Enter w polu szukania nie może wysłać całego formularza.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        className={SHEET_INPUT}
      />
      {status && (
        <p role="status" className="px-1 py-2 text-[15px] text-ink-soft">
          {status}
        </p>
      )}
      <ul className="grid grid-cols-1 gap-1.5">
        {shown.map((expense) => (
          <Option
            key={expense.id}
            checked={value === expense.id}
            onPick={() => {
              setChosen(expense);
              onChange(expense.id);
            }}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium max-sm:leading-snug max-sm:whitespace-normal wrap-break-word">{expense.title}</span>
              <span className="block truncate text-[13px] text-ink-soft max-sm:leading-snug max-sm:whitespace-normal wrap-break-word">
                {longDate(expense.date, today)} · {expense.category.name}
              </span>
            </span>
            <span className="text-right text-[13px] whitespace-nowrap text-ink-soft tabular-nums">
              <span className="line-through">{money(expense.cost)}</span>
              <span className="block text-[15px] font-semibold text-ink">
                <span className="sr-only">po zwrocie </span>
                {money(expense.cost - transfer.amount)}
              </span>
            </span>
          </Option>
        ))}
        <Option checked={value === "przychod"} onPick={() => onChange("przychod")}>
          <span className="text-[15px]">Nie mam tu tego wydatku, zapisz jako przychód</span>
        </Option>
      </ul>
    </fieldset>
  );
}
