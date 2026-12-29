"use client";

import type { CSSProperties } from "react";
import { Repeat } from "lucide-react";
import { toast } from "sonner";

import { hideHintAction } from "@/app/(app)/stale/actions";
import { useSave } from "@/components/accounts/use-save";
import { glassButton } from "@/components/glass/button";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { useRecurringEditor } from "@/components/recurring/recurring-provider";
import { valueForCategory } from "@/lib/categories";
import { monthGenitive } from "@/lib/dashboard";
import { formatGrosze } from "@/lib/history-query";
import { shortMoney, wholeZloty } from "@/lib/money";
import { describeFrequency } from "@/lib/recurring";
import type { RuleHint } from "@/lib/recurring-hints";
import { cn } from "@/lib/utils";

function Hint({ hint }: { hint: RuleHint }) {
  const { openNewRule } = useRecurringEditor();
  const { busy, run } = useSave({
    onError: (text) => toast.error("Nie zapisano", { description: text }),
  });
  const { title, category, amount, frequency, intervalCount, since, yearly } = hint;
  const income = category.type === "przychod";

  return (
    <li className="flex flex-wrap items-center gap-3.5 border-t border-ink-line py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white">
        <Repeat className="size-[18px]" />
      </span>
      <div className="min-w-60 flex-1 @max-[600px]:min-w-40">
        <h3 className="font-semibold">
          {title} wygląda na {income ? "stały wpływ" : "stałą płatność"}
        </h3>
        <p className="text-sm text-ink-soft">
          {shortMoney(amount)} {describeFrequency(frequency, intervalCount).toLowerCase()}, od{" "}
          {monthGenitive(since)}. Rocznie to {wholeZloty(yearly)} zł.
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          aria-label={`Dodaj: ${title}`}
          disabled={busy}
          onClick={() =>
            openNewRule({
              amount: formatGrosze(amount),
              type: category.type,
              categoryValue: valueForCategory(category),
              accountId: hint.accountId,
              description: hint.description,
              frequency,
              intervalCount,
              nextDate: hint.next,
            })
          }
          className={glassButton()}
        >
          Dodaj
        </button>
        <button
          type="button"
          aria-label={`Nie podpowiadaj: ${title}`}
          disabled={busy}
          onClick={() => run(() => hideHintAction(hint.key))}
          className={glassButton({ tone: "light" })}
        >
          Nie podpowiadaj
        </button>
      </div>
    </li>
  );
}

/** Wpisy, które się powtarzają, a nie mają zlecenia. */
export function HintsCard({ index, hints }: { index: number; hints: RuleHint[] }) {
  return (
    <section
      aria-label="Podpowiedzi"
      className={cn(SPAN.full, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <ul className="grid grid-cols-1">
        {hints.map((hint) => (
          <Hint key={hint.key} hint={hint} />
        ))}
      </ul>
    </section>
  );
}
