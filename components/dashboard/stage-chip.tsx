import { findView, type ViewId } from "@/lib/navigation";

/**
 * „etap 3” przy elemencie, który stoi już na swoim miejscu, ale zacznie działać
 * razem z podanym widokiem (etapy: DO_ZROBIENIA.md).
 */
export function StageChip({ view }: { view: ViewId }) {
  return (
    <span className="shrink-0 rounded-xl bg-ink/8 px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap text-ink-soft">
      etap {findView(view)?.stage}
    </span>
  );
}
