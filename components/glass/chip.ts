import { cn } from "@/lib/utils";

/**
 * Przycisk-wybór w oknie, na jednolitym tle: kategoria, konto, rodzaj konta. Na telefonie
 * długa nazwa zawija się zamiast ucinać.
 */
export const sheetChip = (active: boolean) =>
  cn(
    "hit-44 inline-flex h-10 max-w-full cursor-pointer items-center gap-2 rounded-full px-3.5 text-[15px] font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
    "max-sm:h-auto max-sm:min-h-10 max-sm:rounded-[20px] max-sm:py-1.5 max-sm:text-left max-sm:leading-snug max-sm:[&>span]:wrap-anywhere max-sm:[&>span]:whitespace-normal",
    active ? "bg-ink text-white" : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
  );
