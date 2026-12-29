import type { CSSProperties, ReactNode } from "react";
import { FileChartColumn } from "lucide-react";

import { EntryButton } from "@/components/analytics/entry-button";
import { AccentTitle } from "@/components/glass/accent-title";
import { CategoryIcon } from "@/components/glass/category-icon";
import { Glow } from "@/components/glass/glow";
import { SPAN, TOUCH_WRAP } from "@/components/glass/grid";
import { Stat } from "@/components/glass/stat";
import { categoryOf, toGrosze, type Category, type Entry, type Id } from "@/lib/budget";
import { wholeMoney } from "@/lib/money";
import { longDate } from "@/lib/piggy-bank";
import { ruleTitle } from "@/lib/recurring-plan";
import type { ReportFigure, ReportMessage } from "@/lib/report-message";
import { cn } from "@/lib/utils";

/** Karta główna: jak wypadł miesiąc albo rok i na co poszło najwięcej naraz. */
export function ReportCard({
  message: { label, title, text },
  figures,
  largest,
  largestLabel = "Największe wydatki",
  categoryById,
  today,
  children,
}: {
  message: ReportMessage;
  figures: ReportFigure[];
  largest: Entry[];
  largestLabel?: string;
  categoryById: Map<Id, Category>;
  today: string;
  /** Przycisk pod zdaniem, gdy nie ma jeszcze liczb. */
  children?: ReactNode;
}) {
  return (
    <section
      data-tone="dark"
      className={cn(
        SPAN.wide,
        "rise glow-card glass-accent grid min-h-[330px] items-center gap-[26px] rounded-[26px] p-7 text-white @max-[600px]:min-h-0 @max-[600px]:p-5",
        largest.length > 0 && "@min-[560px]:grid-cols-[minmax(0,1fr)_250px]"
      )}
      style={{ "--i": 1 } as CSSProperties}
    >
      <Glow />
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-white/16 px-3 py-[5px] text-[13px]">
          <FileChartColumn aria-hidden className="size-[18px]" />
          {label}
        </p>
        <AccentTitle title={title} from={1} />
        <p className="max-w-[46ch] text-[15px] leading-normal text-white/85">{text}</p>
        {figures.length > 0 && (
          <dl className="mt-[18px] flex flex-wrap gap-x-[26px] gap-y-3 @max-[600px]:grid @max-[600px]:grid-cols-2 @max-[600px]:gap-x-3">
            {figures.map((figure) => (
              <Stat key={figure.label} {...figure} />
            ))}
          </dl>
        )}
        {children && <div className="mt-5">{children}</div>}
      </div>
      {largest.length > 0 && (
        <div>
          <h3 className="mb-2.5 text-sm font-medium text-white/80">{largestLabel}</h3>
          <ul className="grid grid-cols-1 gap-2">
            {largest.map((entry) => {
              const category = categoryOf(entry, categoryById);
              const name = ruleTitle(entry.description, category);
              return (
                <li key={entry.id}>
                  <EntryButton
                    entry={entry}
                    className="flex items-center gap-3 rounded-2xl bg-white/10 px-[13px] py-[9px] transition-colors hover:bg-white/18"
                  >
                    <CategoryIcon category={category} dark />
                    <span className="min-w-0 flex-1">
                      <span
                        title={name}
                        className={cn("block truncate font-medium", TOUCH_WRAP)}
                      >
                        {name}
                      </span>
                      <span className="block text-[13px] text-white/80">
                        {longDate(entry.date, today)}
                      </span>
                    </span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">
                      {wholeMoney(toGrosze(entry.amount))}
                    </span>
                  </EntryButton>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
