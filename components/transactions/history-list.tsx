"use client";

import { useEffect, useMemo, useState } from "react";

import { glassButton } from "@/components/glass/button";
import { EntryRow } from "@/components/transactions/entry-row";
import { RefundRow } from "@/components/transactions/refund-row";
import { TransferRow } from "@/components/transactions/transfer-row";
import type { Account } from "@/lib/accounts";
import { signedMoney } from "@/lib/money";
import {
  MONTH_NAMES,
  categoryOf,
  formatDate,
  parseDateKey,
  type Category,
  type Id,
} from "@/lib/budget";
import { historyParams, type HistoryQuery } from "@/lib/history-query";
import { daySections, isRefundRow, isTransferRow, type HistoryRow } from "@/lib/history-rows";
import type { HistoryPage } from "@/lib/server/history";
import { dayLabel } from "@/lib/transaction-groups";

interface Loaded {
  /** Pierwsza strona, do której należą dociągnięte starsze wpisy. */
  first: HistoryPage;
  older: HistoryRow[];
  /** Ile stron dociągnięto. */
  pages: number;
  next: string | null;
}

const start = (page: HistoryPage): Loaded => ({
  first: page,
  older: [],
  pages: 0,
  next: page.next,
});

async function fetchPage(search: string, cursor: string): Promise<HistoryPage> {
  const params = new URLSearchParams(search);
  params.set("kursor", cursor);
  const response = await fetch(`/transakcje/strona?${params}`);
  const page = (await response.json()) as HistoryPage;
  if (page.error) throw new Error(page.error);
  return page;
}

const monthOf = (date: string) => date.slice(0, 7);

function monthLabel(date: string) {
  const day = parseDateKey(date);
  return `${MONTH_NAMES[day.getMonth()]} ${day.getFullYear()}`;
}

// Rodzic daje nowy `key` przy zmianie filtrów, więc nowa `page` w tym samym
// komponencie oznacza odświeżone dane (dodany, zmieniony albo usunięty wpis).
export function HistoryList({
  page,
  query,
  categoryById,
  accounts,
  today,
}: {
  page: HistoryPage;
  query: HistoryQuery;
  categoryById: Map<Id, Category>;
  accounts: Account[];
  today: string;
}) {
  const [loaded, setLoaded] = useState<Loaded>(() => start(page));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = historyParams(query).toString();

  if (loaded.first !== page && loaded.pages === 0) setLoaded(start(page));

  // Odświeżone dane przy dociągniętych stronach: pobieramy tyle samo stron od
  // nowa, a do tego czasu zostaje stara lista. Inaczej po edycji wpisu sprzed
  // roku lista skróciłaby się i uciekła spod palca.
  const { first, pages } = loaded;
  useEffect(() => {
    if (first === page || pages === 0) return;
    let cancelled = false;
    void (async () => {
      const fresh = start(page);
      try {
        while (fresh.pages < pages && fresh.next) {
          const next = await fetchPage(search, fresh.next);
          fresh.older.push(...next.rows);
          fresh.next = next.next;
          fresh.pages++;
        }
      } catch {
        // Bez sieci pokazujemy to, co się udało; resztę dociągnie przycisk.
      }
      if (!cancelled) setLoaded(fresh);
    })();
    return () => {
      cancelled = true;
    };
  }, [first, page, pages, search]);

  async function loadOlder(cursor: string) {
    setLoading(true);
    setError(null);
    try {
      const next = await fetchPage(search, cursor);
      setLoaded((prev) =>
        prev.first === page
          ? {
              first: page,
              older: [...prev.older, ...next.rows],
              pages: prev.pages + 1,
              next: next.next,
            }
          : prev
      );
    } catch {
      setError("Nie udało się pobrać starszych wpisów. Spróbuj ponownie.");
    } finally {
      setLoading(false);
    }
  }

  const rows = useMemo(() => [...first.rows, ...loaded.older], [first.rows, loaded.older]);
  const sections = useMemo(() => daySections(rows), [rows]);
  const byAmount = query.sort === "amount_asc" || query.sort === "amount_desc";
  const now = useMemo(() => parseDateKey(today), [today]);

  const show = (row: HistoryRow) => {
    const when = byAmount ? formatDate(row.date) : undefined;
    if (isTransferRow(row)) {
      return <TransferRow key={row.key} transfer={row.transfer} accounts={accounts} when={when} />;
    }
    if (isRefundRow(row)) {
      return <RefundRow key={row.key} refund={row.refund} accounts={accounts} when={when} />;
    }
    return (
      <EntryRow
        key={row.key}
        group={row}
        category={categoryOf(row.entries[0], categoryById)}
        accounts={accounts}
        when={when}
      />
    );
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      {byAmount ? (
        <ul className="grid grid-cols-1 gap-2">{rows.map(show)}</ul>
      ) : (
        sections.map((section, i) => (
          <section key={section.date}>
            {(i === 0 || monthOf(sections[i - 1].date) !== monthOf(section.date)) && (
              <h2 className="mb-3 px-3.5 pt-1 text-xl font-semibold tracking-[-0.02em]">
                {monthLabel(section.date)}
              </h2>
            )}
            <div className="mb-2 flex items-baseline justify-between gap-3 px-3.5">
              <h3 className="text-[15px] font-medium first-letter:uppercase">
                {dayLabel(section.date, now)}
              </h3>
              {section.total !== null && (
                <span className="text-sm whitespace-nowrap tabular-nums">
                  <span className="sr-only">Razem </span>
                  {signedMoney(section.total)}
                </span>
              )}
            </div>
            <ul className="grid grid-cols-1 gap-2">{section.rows.map(show)}</ul>
          </section>
        ))
      )}

      {error && (
        <p role="alert" className="text-center text-[15px] font-medium text-danger">
          {error}
        </p>
      )}
      {loaded.next && (
        <button
          type="button"
          disabled={loading}
          onClick={() => loaded.next && void loadOlder(loaded.next)}
          className={glassButton({ tone: "light", className: "justify-self-center" })}
        >
          {loading ? "Wczytywanie…" : byAmount ? "Pokaż więcej" : "Pokaż następne dni"}
        </button>
      )}
    </div>
  );
}
