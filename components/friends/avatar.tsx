import { cn } from "@/lib/utils";

/** Pierwsza litera nazwy w krążku. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-full bg-ink text-[15px] font-semibold text-white uppercase",
        className
      )}
    >
      {name.charAt(0) || "?"}
    </span>
  );
}
