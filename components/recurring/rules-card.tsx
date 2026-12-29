import type { CSSProperties } from "react";

import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { ACTIONS, RULE_GRID } from "@/components/recurring/rule-grid";
import { RuleRow } from "@/components/recurring/rule-row";
import { findAccount, type Account } from "@/lib/accounts";
import type { Entry, Id } from "@/lib/budget";
import type { RuleGroups, RuleView } from "@/lib/recurring-plan";
import { cn } from "@/lib/utils";

/** Wszystkie stałe płatności i wpływy, w grupach. */
export function RulesCard({
  index,
  groups,
  lastEntries,
  accounts,
  today,
}: {
  index: number;
  groups: RuleGroups;
  /** Ostatni wpis każdej płatności, według id zlecenia. */
  lastEntries: Map<Id, Entry>;
  accounts: Account[];
  today: string;
}) {
  const sections: { title: string; views: RuleView[] }[] = [
    { title: "Płatności", views: groups.payments },
    { title: "Wpływy", views: groups.income },
    { title: "Odkładanie", views: groups.saving },
    { title: "Wstrzymane i zakończone", views: groups.stopped },
  ].filter(({ views }) => views.length > 0);

  return (
    <section
      className={cn(SPAN.full, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      {sections.map(({ title, views }, i) => (
        <div key={title} className={cn(i > 0 && "mt-5")}>
          <div className="flex items-end">
            <div className={cn(RULE_GRID, "px-2 pb-1.5 text-[13px] text-ink-soft @max-[600px]:px-0")}>
              <h2 className="col-span-2 text-lg font-semibold tracking-[-0.01em] text-ink">{title}</h2>
              {/* Podpisy kolumn są też w wierszach, dla czytnika ekranu. */}
              {i === 0 && (
                <>
                  <span aria-hidden className="hidden @min-[860px]:block">
                    Następna
                  </span>
                  <span aria-hidden className="hidden text-right @min-[860px]:block">
                    Kwota
                  </span>
                  <span aria-hidden className="hidden text-right whitespace-nowrap @min-[860px]:block">
                    Przez 12 mies.
                  </span>
                </>
              )}
            </div>
            <span className={cn(ACTIONS, "@max-[600px]:hidden")} />
          </div>
          <ul className="grid grid-cols-1">
            {views.map((view) => (
              <RuleRow
                key={view.rule.id}
                view={view}
                last={lastEntries.get(view.rule.id)}
                account={findAccount(accounts, view.rule.account_id)?.name}
                today={today}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
