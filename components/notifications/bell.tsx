"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bell as BellIcon } from "lucide-react";

import { TaskItem } from "@/components/friends/task-item";
import { glassButton } from "@/components/glass/button";
import { NoticeItem } from "@/components/notifications/notice-item";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { plural } from "@/lib/budget";
import { warsawToday } from "@/lib/today";
import { cn } from "@/lib/utils";

const PANEL_ID = "powiadomienia";

/**
 * Dzwonek w stopce menu: liczy sprawy do decyzji i nieprzeczytane powiadomienia. Lista to
 * natywny `popover`, więc kliknięcie obok, Esc i otwarcie okna zamykają ją same.
 */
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
  const { inbox, failed, tasks, notices, markRead, reload } = useNotifications();
  const panel = useRef<HTMLDivElement>(null);
  // Otwarcie listy zeruje licznik, ale kropki przy nowych zostają do następnego otwarcia.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const unread = notices.filter((notice) => notice.unread);
  const count = tasks.length + unread.length;

  function onToggle(open: boolean) {
    if (!open) return;
    setFresh(new Set(unread.map(({ key }) => key)));
    markRead();
  }

  return (
    <>
      <button
        type="button"
        popoverTarget={PANEL_ID}
        title={open ? undefined : "Powiadomienia"}
        aria-label={
          count > 0 ? `Powiadomienia, ${count} ${plural(count, "nowe", "nowe", "nowych")}` : "Powiadomienia"
        }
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

      <div
        ref={panel}
        id={PANEL_ID}
        popover="auto"
        role="dialog"
        data-tone="light"
        aria-label="Powiadomienia"
        onToggle={(e) => onToggle(e.newState === "open")}
        className="scroll-thin fixed inset-auto bottom-(--shell-bottom) m-0 max-h-[min(620px,calc(100dvh-40px))] w-[min(400px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-[26px] bg-[#f8f6f3] p-4 text-ink shadow-[0_40px_80px_-20px_rgb(0_0_0/0.6)]"
        style={{ left: `calc(var(--shell-left) + ${open ? 244 : 76}px + 16px)` }}
      >
        <header className="mb-3 flex items-center justify-between gap-3 px-1.5">
          <h2 className="text-lg font-semibold tracking-[-0.01em]">Powiadomienia</h2>
          <Link
            href="/znajomi"
            onClick={() => panel.current?.hidePopover()}
            className="text-sm font-medium underline-offset-4 hover:underline"
          >
            Znajomi
          </Link>
        </header>
        {tasks.length + notices.length > 0 ? (
          <ul className="grid grid-cols-1 gap-2">
            {tasks.map((task) => (
              <TaskItem
                key={task.key}
                task={task}
                today={warsawToday()}
                className="bg-white shadow-[inset_0_0_0_1px_var(--ink-line)]"
              />
            ))}
            {notices.map((notice) => (
              <NoticeItem
                key={notice.key}
                notice={notice}
                fresh={fresh.has(notice.key)}
                onOpen={() => panel.current?.hidePopover()}
              />
            ))}
          </ul>
        ) : failed ? (
          <div role="alert" className="grid justify-items-center gap-3 px-4 py-8 text-center">
            <p className="text-[15px]">Nie udało się wczytać powiadomień.</p>
            <button type="button" onClick={() => void reload()} className={glassButton()}>
              Spróbuj ponownie
            </button>
          </div>
        ) : (
          <p className="px-4 py-8 text-center text-[15px] text-ink-soft">
            {inbox ? "Nie masz żadnych powiadomień." : "Wczytywanie…"}
          </p>
        )}
      </div>
    </>
  );
}
