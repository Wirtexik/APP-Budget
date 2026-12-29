"use client";

import { Bell as BellIcon } from "lucide-react";

import { glassButton } from "@/components/glass/button";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { plural } from "@/lib/budget";
import { cn } from "@/lib/utils";

/** Lista z notifications-panel.tsx, którą otwierają oba dzwonki. */
export const PANEL_ID = "powiadomienia";

/** Ile spraw czeka na decyzję razem z nieprzeczytanymi powiadomieniami. */
function useBell() {
  const { tasks, notices } = useNotifications();
  const count = tasks.length + notices.filter((notice) => notice.unread).length;
  const label =
    count > 0 ? `Powiadomienia, ${count} ${plural(count, "nowe", "nowe", "nowych")}` : "Powiadomienia";
  return { count, label };
}

/** Dzwonek w stopce menu na komputerze. */
export function Bell({
  open,
  className,
  labelClassName,
}: {
  /** Menu rozwinięte: liczba stoi w wierszu, a nie na ikonie. */
  open: boolean;
  className: string;
  labelClassName: string;
}) {
  const { count, label } = useBell();
  return (
    <button
      type="button"
      popoverTarget={PANEL_ID}
      title={open ? undefined : "Powiadomienia"}
      aria-label={label}
      data-nav-item
      className={className}
    >
      <BellIcon aria-hidden />
      <span className={labelClassName}>Powiadomienia</span>
      {count > 0 && (
        <span
          aria-hidden
          className={cn(
            "grid place-items-center rounded-full bg-white font-semibold text-ink tabular-nums",
            open
              ? "ml-auto h-[21px] min-w-[21px] px-1.5 text-xs"
              : "absolute top-[3px] right-[3px] h-[17px] min-w-[17px] px-1 text-[11px]"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** Dzwonek w nagłówku widoku na telefonie. */
export function RoundBell() {
  const { count, label } = useBell();
  return (
    <button
      type="button"
      popoverTarget={PANEL_ID}
      aria-label={label}
      className={cn(glassButton({ tone: "light" }), "relative size-11 px-0 [&_svg]:size-5")}
    >
      <BellIcon aria-hidden />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-ink px-[5px] text-xs leading-none font-semibold text-white tabular-nums"
        >
          {count}
        </span>
      )}
    </button>
  );
}
