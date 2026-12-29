import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { SPAN } from "@/components/glass/grid";
import { glassButton } from "@/components/glass/button";
import { RetryButton } from "@/components/glass/retry-button";
import { EntryRow } from "@/components/transactions/entry-row";
import type { Account } from "@/lib/accounts";
import { categoryOf, type Category, type Id } from "@/lib/budget";
import { pastDayLabel } from "@/lib/dashboard";
import type { RecentResult } from "@/lib/server/dashboard";
import { cn } from "@/lib/utils";

/** Ostatnie wiersze Transakcji; działają tak samo (łączenie, edycja po kliknięciu). */
export function RecentEntries({
  index,
  result,
  categoryById,
  accounts,
  today,
}: {
  index: number;
  result: RecentResult;
  categoryById: Map<Id, Category>;
  accounts: Account[];
  today: string;
}) {
  const { error, groups } = result;
  return (
    <section
      className={cn(SPAN.full, "rise glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <header className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">Ostatnie wpisy</h2>
        <Link href="/transakcje" className={glassButton({ tone: "light" })}>
          Wszystkie
          <ArrowUpRight aria-hidden />
        </Link>
      </header>
      {error ? (
        <div role="alert" className="grid justify-items-center gap-3 py-6 text-center">
          <p className="text-[15px]">Nie udało się wczytać wpisów.</p>
          <RetryButton />
        </div>
      ) : groups.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2">
          {groups.map((group) => (
            <EntryRow
              key={group.key}
              group={group}
              category={categoryOf(group.entries[0], categoryById)}
              accounts={accounts}
              when={pastDayLabel(group.date, today)}
            />
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-[15px] text-ink-soft">
          Gdy dodasz pierwszy wydatek albo przychód, pojawi się tutaj.
        </p>
      )}
    </section>
  );
}
