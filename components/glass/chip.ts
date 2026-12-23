import { cn } from "@/lib/utils";

/** Przycisk-wybór w oknie, na jednolitym tle: kategoria, konto, rodzaj konta. */
export const sheetChip = (active: boolean) =>
  cn(
    "inline-flex h-10 max-w-full cursor-pointer items-center gap-2 rounded-full px-3.5 text-[15px] font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
    active ? "bg-ink text-white" : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
  );
