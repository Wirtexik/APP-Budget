import Link from "next/link";
import { CalendarClock, Gauge, PiggyBank, type LucideIcon } from "lucide-react";

import type { NoticeKind, UserNotice } from "@/lib/notices";
import { cn } from "@/lib/utils";

const ICONS: Record<NoticeKind, LucideIcon> = {
  limit: Gauge,
  payment: CalendarClock,
  goal: PiggyBank,
};

/** Powiadomienie, które tylko informuje; kliknięcie prowadzi do widoku, którego dotyczy. */
export function NoticeItem({
  notice,
  fresh,
  onOpen,
}: {
  notice: UserNotice;
  /** Nowe od ostatniego otwarcia listy. */
  fresh: boolean;
  onOpen: () => void;
}) {
  const Icon = ICONS[notice.kind];
  return (
    <li className="rounded-2xl bg-white shadow-[inset_0_0_0_1px_var(--ink-line)]">
      <Link
        href={notice.href}
        onClick={onOpen}
        className="flex items-center gap-3 rounded-2xl p-3.5 transition-colors hover:bg-ink/5"
      >
        <span
          aria-hidden
          className={cn(
            "grid size-[38px] shrink-0 place-items-center rounded-full",
            notice.kind === "limit" ? "bg-[#ffd9d3] text-danger" : "bg-ink/7"
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-medium">{notice.title}</span>
          <span className="block text-[13px] text-ink-soft">{notice.text}</span>
        </span>
        {fresh && (
          <span className="size-2 shrink-0 rounded-full bg-ink">
            <span className="sr-only">nowe</span>
          </span>
        )}
      </Link>
    </li>
  );
}
