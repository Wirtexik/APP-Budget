"use client";

import { Pause, Play } from "lucide-react";
import { toast } from "sonner";

import { toggleRuleAction } from "@/app/(app)/stale/actions";
import { useAskMissed } from "@/components/accounts/missed-entries";
import { useSave } from "@/components/accounts/use-save";
import { Tip } from "@/components/glass/tip";
import type { RuleView } from "@/lib/recurring-plan";

/** Wstrzymanie i wznowienie jednym kliknięciem. */
export function ToggleRule({ view: { rule, title } }: { view: RuleView }) {
  const askMissed = useAskMissed();
  const { busy, run } = useSave({
    // Wznowione z terminem na dziś od razu daje wpis.
    onDone: () => void askMissed(),
    onError: (text) => toast.error("Nie zapisano", { description: text }),
  });
  const Icon = rule.is_active ? Pause : Play;
  const label = rule.is_active ? "Wstrzymaj" : "Wznów";

  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`${label}: ${title}`}
      onClick={() => run(() => toggleRuleAction(rule.id, !rule.is_active))}
      className="group/tip relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-white hover:text-ink disabled:opacity-50"
    >
      <Icon aria-hidden className="size-[18px]" />
      <Tip align="end">{label}</Tip>
    </button>
  );
}
