import { accountStyle } from "@/lib/account-style";
import type { Account } from "@/lib/accounts";
import { cn } from "@/lib/utils";

/** Ikona konta w krążku: białym albo w kolorze wybranym przez użytkownika. */
export function AccountIcon({
  account,
  className,
}: {
  account: Pick<Account, "kind" | "icon" | "color">;
  className?: string;
}) {
  const { icon: Icon, color } = accountStyle(account);
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-full bg-white text-ink [&_svg]:size-[18px]",
        color && !color.ink && "text-white",
        className
      )}
      style={color ? { backgroundColor: color.hex } : undefined}
    >
      <Icon />
    </span>
  );
}
