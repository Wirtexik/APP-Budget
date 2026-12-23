"use client";

import { useMemo, useOptimistic, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";

import { glassButton } from "@/components/glass/button";
import { Notice } from "@/components/glass/notice";
import { HistoryList } from "@/components/transactions/history-list";
import { HistoryToolbar } from "@/components/transactions/history-toolbar";
import type { Account } from "@/lib/accounts";
import { money } from "@/lib/money";
import { plural, pluralEntries, type Category } from "@/lib/budget";
import { EMPTY_QUERY, historyParams, isNarrowed, type HistoryQuery } from "@/lib/history-query";
import type { HistoryPage } from "@/lib/server/history";
import { MERGE_COOKIE, saveUiCookie } from "@/lib/ui-cookies";
import { cn } from "@/lib/utils";

const PATH = "/transakcje";

// Filtry żyją w adresie, a wyniki liczy serwer. Kontrolki pokazują wybór od
// razu (`useOptimistic`), więc szybkie klikanie nie czeka na odpowiedź.
export function HistoryView({
  query,
  categories,
  accounts,
  page,
  merge,
  today,
}: {
  query: HistoryQuery;
  categories: Category[];
  accounts: Account[];
  page: HistoryPage;
  merge: boolean;
  today: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [current, setCurrent] = useOptimistic(query);
  const [merging, setMerging] = useOptimistic(merge);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  function changeQuery(next: HistoryQuery) {
    startTransition(() => {
      setCurrent(next);
      const params = historyParams(next).toString();
      router.replace(params ? `${PATH}?${params}` : PATH, { scroll: false });
    });
  }

  function changeMerging(next: boolean) {
    saveUiCookie(MERGE_COOKIE, next);
    startTransition(() => {
      setMerging(next);
      router.refresh();
    });
  }

  const { summary } = page;

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="rise relative z-10" style={{ "--i": 1 } as CSSProperties}>
        <HistoryToolbar
          query={current}
          onChange={changeQuery}
          categories={categories}
          categoryById={categoryById}
          accounts={accounts}
          merging={merging}
          onMergingChange={changeMerging}
          today={today}
        />
        <p role="status" className={cn("px-3.5 text-[15px]", summary && "mt-4")}>
          {summary &&
            [
              !query.transfersOnly && `${summary.entries} ${pluralEntries(summary.entries)}`,
              summary.expenses > 0 && `wydatki ${money(summary.expenses)}`,
              summary.income > 0 && `przychody ${money(summary.income)}`,
              (query.transfersOnly || summary.transfers > 0) &&
                `${summary.transfers} ${plural(summary.transfers, "transfer", "transfery", "transferów")}`,
              summary.refunds > 0 &&
                `${summary.refunds} ${plural(summary.refunds, "zwrot", "zwroty", "zwrotów")}`,
            ]
              .filter(Boolean)
              .join(" · ")}
        </p>
      </div>

      <div
        aria-busy={pending}
        className={cn("rise transition-opacity duration-200", pending && "opacity-60")}
        style={{ "--i": 2 } as CSSProperties}
      >
        {page.error ? (
          <Notice
            alert
            title="Nie udało się pobrać wpisów"
            action={
              <button
                type="button"
                className={glassButton()}
                onClick={() => startTransition(() => router.refresh())}
              >
                Spróbuj ponownie
              </button>
            }
          >
            {page.error}
          </Notice>
        ) : page.rows.length > 0 ? (
          <HistoryList
            key={`${historyParams(query)}|${merge}`}
            page={page}
            query={query}
            categoryById={categoryById}
            accounts={accounts}
            today={today}
          />
        ) : isNarrowed(query) ? (
          <Notice
            title="Nic nie pasuje do filtrów"
            action={
              <button
                type="button"
                className={glassButton()}
                onClick={() => changeQuery({ ...EMPTY_QUERY, sort: query.sort })}
              >
                Pokaż całą historię
              </button>
            }
          >
            Zmień zakres albo wyszukiwane słowo.
          </Notice>
        ) : (
          <Notice title="Nie masz jeszcze wpisów">
            Gdy dodasz pierwszy wydatek albo przychód, pojawi się tutaj.
          </Notice>
        )}
      </div>
    </div>
  );
}
