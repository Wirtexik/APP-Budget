import { categoryLook, type StyledCategory } from "@/lib/category-style";
import { cn } from "@/lib/utils";

/** Ikona kategorii w krążku: białym albo w kolorze wybranym w Ustawieniach. */
export function CategoryIcon({
  category,
  dark = false,
  className,
}: {
  /** `undefined` – wpis bez kategorii. */
  category: StyledCategory | undefined;
  /** Na ciemnej karcie. */
  dark?: boolean;
  className?: string;
}) {
  const { icon: Icon, color } = categoryLook(category);
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-full [&_svg]:size-[18px]",
        dark ? "bg-white/16" : "bg-white text-ink",
        color && (color.ink ? "text-ink" : "text-white"),
        className
      )}
      style={color ? { backgroundColor: color.hex } : undefined}
    >
      <Icon />
    </span>
  );
}
