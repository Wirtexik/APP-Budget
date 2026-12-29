"use client";

import { TOUCH_WRAP } from "@/components/glass/grid";
import type { SettlingItem } from "@/lib/alignment";
import type { Id } from "@/lib/budget";
import { pastDayLabel } from "@/lib/dashboard";
import { signedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Ostatnie ruchy na koncie przy wyrównaniu. Zaznaczone są już w podanej kwocie;
 * odznaczone bank dopiero rozliczy, więc aplikacja doliczy je sama.
 */
export function SettlingList({
  items,
  today,
  pending,
  disabled,
  onChange,
}: {
  items: SettlingItem[];
  today: string;
  pending: ReadonlySet<Id>;
  disabled: boolean;
  onChange: (pending: ReadonlySet<Id>) => void;
}) {
  function toggle(id: Id, included: boolean) {
    const next = new Set(pending);
    if (included) next.delete(id);
    else next.add(id);
    onChange(next);
  }

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2">
      <legend className="mb-1 text-[15px] font-medium">Czy ta kwota już to uwzględnia?</legend>
      <p className="text-[13px] text-ink-soft">Odznacz to, czego bank jeszcze nie rozliczył.</p>
      <ul className="grid grid-cols-1 gap-1.5">
        {items.map(({ id, title, date, amount }) => (
          <li key={id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-white px-3.5 py-2 shadow-[inset_0_0_0_1px_var(--ink-line)]">
              <input
                type="checkbox"
                checked={!pending.has(id)}
                onChange={(e) => toggle(id, e.target.checked)}
                className="size-[18px] shrink-0 cursor-pointer accent-ink"
              />
              <span className={cn("min-w-0 flex-1 truncate text-[15px]", TOUCH_WRAP)}>
                {title}
                <span className="text-[13px] text-ink-soft"> · {pastDayLabel(date, today)}</span>
              </span>
              <span className="text-[15px] font-medium whitespace-nowrap tabular-nums">
                {signedMoney(amount)}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
