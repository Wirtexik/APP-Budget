import { Repeat } from "lucide-react";

import { isTermRow, type CalendarRow, type DayChip as Chip } from "@/lib/calendar";
import { isRefundRow, isTransferRow } from "@/lib/history-rows";
import { tightMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const CHIP = "flex items-center gap-[5px] rounded-lg px-[7px] py-[3px] text-[13px] leading-tight";
/** Zaplanowane mają sam obrys. */
const OUTLINE = "shadow-[inset_0_0_0_1px_rgb(23_24_28/0.3)]";

/** Znaczek stałej płatności do legendy. */
export function PlannedChip() {
  return (
    <span className={cn(CHIP, OUTLINE, "text-ink")}>
      <Repeat aria-hidden className="size-3" />
      zaplanowane
    </span>
  );
}

/** Wiersz dnia w skrócie: nazwa i kwota w pełnych złotych. */
export function DayChip({
  row,
  chip: { title, count, amount, incoming },
  planned,
  movable,
  lifted,
}: {
  row: CalendarRow;
  chip: Chip;
  /** Jeszcze się nie wydarzyło. */
  planned: boolean;
  movable: boolean;
  /** Właśnie jedzie pod kursorem. */
  lifted: boolean;
}) {
  // Transfer i zwrot to nie wydatek ani przychód, więc są cichsze od wpisów.
  const aside = isTransferRow(row) || isRefundRow(row);
  return (
    <span
      data-move={movable ? row.key : undefined}
      className={cn(
        CHIP,
        "transition-opacity",
        planned ? OUTLINE : "bg-white/85",
        aside && "text-ink-soft",
        movable && "cursor-grab hover:bg-white",
        lifted && "opacity-35"
      )}
    >
      {isTermRow(row) && <Repeat aria-hidden className="size-3 shrink-0" />}
      <span className="flex min-w-0 flex-1 gap-1">
        <span title={title} className="truncate">
          {title}
        </span>
        {count > 1 && <span className="shrink-0">×{count}</span>}
      </span>
      <span
        className={cn("shrink-0 tabular-nums", incoming && !aside && "font-semibold text-positive")}
      >
        {incoming && "+"}
        {tightMoney(amount)}
      </span>
    </span>
  );
}
