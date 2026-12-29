"use client";

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";

import { TaskItem } from "@/components/friends/task-item";
import { glassButton } from "@/components/glass/button";
import { PopoverShield } from "@/components/glass/popover-shield";
import { PANEL_ID } from "@/components/notifications/bell";
import { NoticeItem } from "@/components/notifications/notice-item";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { warsawToday } from "@/lib/today";

/**
 * Lista powiadomień. Stoi w powłoce raz, a otwierają ją dwa dzwonki: w menu na komputerze
 * (lista obok menu) i w nagłówku widoku na telefonie (lista pod nagłówkiem). To natywny
 * `popover`, więc kliknięcie obok, Esc i otwarcie okna zamykają ją same.
 */
export function NotificationsPanel({ menuWidth }: { menuWidth: number }) {
  const { inbox, failed, tasks, notices, markRead, reload } = useNotifications();
  const panel = useRef<HTMLDivElement>(null);
  // Otwarcie listy zeruje licznik, ale kropki przy nowych zostają do następnego otwarcia.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());

  function onToggle(open: boolean) {
    if (!open) return;
    setFresh(new Set(notices.filter((notice) => notice.unread).map(({ key }) => key)));
    markRead();
  }

  return (
    <div
      ref={panel}
      id={PANEL_ID}
      popover="auto"
      role="dialog"
      aria-label="Powiadomienia"
      onToggle={(e) => onToggle(e.newState === "open")}
      className="scroll-thin fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-[26px] bg-[#f8f6f3] p-4 text-ink shadow-[0_40px_80px_-20px_rgb(0_0_0/0.6)] max-md:top-[calc(var(--shell-top)+74px)] max-md:right-(--shell-right) max-md:max-h-[calc(100dvh-var(--shell-top)-var(--shell-bottom)-84px)] max-md:w-[min(400px,calc(100vw-20px))] md:bottom-(--shell-bottom) md:left-[calc(var(--shell-left)+var(--menu)+16px)] md:max-h-[min(620px,calc(100dvh-40px))] md:w-[min(400px,calc(100vw-24px))]"
      style={{ "--menu": `${menuWidth}px` } as CSSProperties}
    >
      <PopoverShield />
      <header className="mb-3 flex items-center justify-between gap-3 px-1.5">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">Powiadomienia</h2>
        <Link
          href="/znajomi"
          onClick={() => panel.current?.hidePopover()}
          className="hit-44 text-sm font-medium underline-offset-4 hover:underline"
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
  );
}
