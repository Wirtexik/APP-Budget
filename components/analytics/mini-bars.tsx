import { Tip } from "@/components/glass/tip";
import { shiftMonth } from "@/lib/calendar";
import { monthName } from "@/lib/dashboard";
import { wholeZloty } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Wydatki z 12 miesięcy w wierszu tabeli; ostatni słupek to oglądany miesiąc. */
export function MiniBars({
  months,
  month,
  className,
}: {
  months: number[];
  month: string;
  className?: string;
}) {
  const highest = Math.max(...months, 1);
  const lines = months.map((amount, i) => {
    const name = monthName(shiftMonth(month, i + 1 - months.length)).slice(0, 3).toLowerCase();
    return { name, amount: `${wholeZloty(amount)} zł` };
  });
  return (
    <span className={cn("group/tip relative max-w-[172px]", className)}>
      <span className="sr-only">
        ostatnie 12 miesięcy: {lines.map(({ name, amount }) => `${name} ${amount}`).join(", ")}
      </span>
      <span aria-hidden className="flex h-[34px] items-end gap-[3px] @max-[600px]:h-[22px] @max-[600px]:gap-px">
        {months.map((amount, i) => (
          <span
            key={i}
            className={cn(
              "min-h-0.5 flex-1 rounded-t-[3px] @max-[600px]:rounded-t-[2px]",
              i === months.length - 1 ? "bg-ink" : "bg-ink/20"
            )}
            style={{ height: `${(amount / highest) * 100}%` }}
          />
        ))}
      </span>
      <Tip className="max-w-none">
        <span className="grid grid-flow-col grid-rows-6 gap-x-5">
          {lines.map(({ name, amount }) => (
            <span key={name} className="flex justify-between gap-2.5 tabular-nums">
              {name} <span>{amount}</span>
            </span>
          ))}
        </span>
      </Tip>
    </span>
  );
}
