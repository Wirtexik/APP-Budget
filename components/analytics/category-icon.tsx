import { FALLBACK_ICON, categoryStyle } from "@/lib/category-style";
import type { Category } from "@/lib/budget";
import { cn } from "@/lib/utils";

/** Ikona kategorii w kółku; `dark` na ciemnej karcie. */
export function CategoryIcon({
  category,
  dark = false,
}: {
  category: Category | undefined;
  dark?: boolean;
}) {
  const Icon = category ? categoryStyle(category).icon : FALLBACK_ICON;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-full",
        dark ? "bg-white/16" : "bg-white"
      )}
    >
      <Icon className="size-[18px]" />
    </span>
  );
}
