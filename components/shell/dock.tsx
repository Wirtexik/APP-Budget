"use client";

import { Fragment, useRef } from "react";
import Link from "next/link";
import { Ellipsis, LogOut, Plus } from "lucide-react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import { Glass } from "@/components/glass/glass";
import { PopoverShield } from "@/components/glass/popover-shield";
import { ViewIcon } from "@/components/shell/view-icon";
import { VIEWS, viewHref, type AppView } from "@/lib/navigation";
import { signOut } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const DOCK = VIEWS.filter((view) => view.dock);
const MORE = VIEWS.filter((view) => !view.dock);
const MENU_ID = "wiecej";

const TILE =
  "flex h-[52px] flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] font-medium transition-colors [&_svg]:size-5";
/** Aktywny widok: przygaszone tło, bo pełna biel jest zarezerwowana dla „+”. */
const ACTIVE = "bg-white/18 text-white";
const MENU_ROW =
  "flex h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-base text-ink hover:bg-ink/5 [&_svg]:size-[18px]";

// Dolny pasek na telefonie: „+” na środku, trzy widoki i „Więcej” z resztą. Menu to
// natywny `popover`, więc dotknięcie obok i „Wstecz”/Esc zamykają je same.
export function Dock({ login, active }: { login: string; active: AppView | undefined }) {
  const { openNew } = useEntryEditor();
  const menu = useRef<HTMLDivElement>(null);
  const inMore = active !== undefined && !active.dock;

  return (
    <div className="relative isolate shrink-0 rounded-[26px] text-white shadow-[0_30px_60px_-34px_rgb(0_0_0/0.7)] md:hidden">
      <Glass anchor="dock" />
      <nav aria-label="Główne menu" data-tone="dark" className="flex gap-1 p-1.5">
        {DOCK.map((view, i) => {
          const current = view.id === active?.id;
          return (
            <Fragment key={view.id}>
              {i === 2 && (
                <button
                  type="button"
                  onClick={() => openNew()}
                  aria-label="Dodaj wpis"
                  className="grid h-[52px] flex-1 cursor-pointer place-items-center"
                >
                  <span className="grid size-[50px] place-items-center rounded-full bg-white text-ink shadow-[0_10px_22px_-8px_rgb(0_0_0/0.7)]">
                    <Plus aria-hidden className="size-6" />
                  </span>
                </button>
              )}
              <Link
                href={viewHref(view)}
                aria-current={current ? "page" : undefined}
                className={cn(TILE, current ? ACTIVE : "text-white/85")}
              >
                <ViewIcon id={view.id} />
                {view.label}
              </Link>
            </Fragment>
          );
        })}
        <button
          type="button"
          popoverTarget={MENU_ID}
          className={cn(TILE, inMore ? ACTIVE : "text-white/85")}
        >
          <Ellipsis aria-hidden />
          Więcej
        </button>
      </nav>

      <div
        ref={menu}
        id={MENU_ID}
        popover="auto"
        className="scroll-thin fixed inset-auto right-(--shell-right) bottom-[calc(var(--shell-bottom)+76px)] m-0 max-h-[calc(100dvh-var(--shell-top)-var(--shell-bottom)-76px)] w-[min(300px,calc(100vw-20px))] overflow-y-auto overscroll-contain rounded-[26px] bg-[#f8f6f3] p-2 shadow-[0_40px_80px_-20px_rgb(0_0_0/0.6)]"
      >
        <PopoverShield />
        <p className="truncate px-3.5 pt-2 pb-1 text-sm text-ink-soft">Zalogowano jako {login}</p>
        {MORE.map((view) => (
          <Link
            key={view.id}
            href={viewHref(view)}
            aria-current={view.id === active?.id ? "page" : undefined}
            onClick={() => menu.current?.hidePopover()}
            className={cn(MENU_ROW, view.id === active?.id && "bg-ink/8 font-medium")}
          >
            <ViewIcon id={view.id} />
            {view.label}
          </Link>
        ))}
        <button type="button" onClick={signOut} className={cn(MENU_ROW, "mt-1 border-t border-ink-line")}>
          <LogOut aria-hidden />
          Wyloguj
        </button>
      </div>
    </div>
  );
}
