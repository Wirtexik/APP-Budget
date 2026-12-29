import { findView, type ViewId } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** „etap 3”. */
export const stageLabel = (view: ViewId) => `etap ${findView(view)?.stage}`;

/**
 * „etap 3” przy elemencie, który stoi już na swoim miejscu, ale zacznie działać
 * razem z podanym widokiem (etapy: DO_ZROBIENIA.md).
 */
export function StageChip({ view, className }: { view: ViewId; className?: string }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-xl bg-ink/8 px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap text-ink-soft",
        className
      )}
    >
      {stageLabel(view)}
    </span>
  );
}
