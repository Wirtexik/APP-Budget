"use client";

import { useLayoutEffect, useRef, type Ref } from "react";
import Link from "next/link";
import { ChevronLeft, LogOut, Search } from "lucide-react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import { Glass } from "@/components/glass/glass";
import { LogoMark } from "@/components/glass/logo-mark";
import { Bell } from "@/components/notifications/bell";
import { ViewIcon } from "@/components/shell/view-icon";
import { NAV_SECTIONS, viewHref, type AppView } from "@/lib/navigation";
import { signOut } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const ROW =
  "relative flex h-11 w-full shrink-0 cursor-pointer items-center gap-3 rounded-2xl px-[15px] text-[15px] whitespace-nowrap transition-colors duration-200 [&_svg]:size-[18px] [&_svg]:shrink-0";

/** Lista powiadomień otwiera się tuż obok menu. */
export const sideNavWidth = (open: boolean) => (open ? 244 : 76);

// Menu boczne (od 768 px). Zwinięte pokazuje same ikony, a podpisy zostają
// w `title` i dla czytnika ekranu.
export function SideNav({
  ref,
  logoRef,
  login,
  active,
  open,
  onToggle,
}: {
  ref: Ref<HTMLElement>;
  logoRef: Ref<HTMLSpanElement>;
  login: string;
  active: AppView | undefined;
  open: boolean;
  onToggle: () => void;
}) {
  const { openPalette } = useEntryEditor();
  const list = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);

  // Biała „pigułka” dojeżdża do aktywnej pozycji. Położenie mierzymy, bo
  // nagłówki grup mają inną wysokość w menu zwiniętym i rozwiniętym.
  useLayoutEffect(() => {
    const current = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (!pill.current) return;
    pill.current.style.opacity = current ? "1" : "0";
    if (current) pill.current.style.transform = `translateY(${current.offsetTop}px)`;
  }, [active, open]);

  const label = cn("transition-opacity duration-200", open ? "opacity-100 delay-150" : "opacity-0");

  return (
    <aside
      ref={ref}
      data-tone="dark"
      className="relative isolate z-10 hidden shrink-0 rounded-[28px] text-white shadow-[0_30px_60px_-34px_rgb(0_0_0/0.7)] transition-[width] duration-500 ease-soft md:block"
      style={{ width: sideNavWidth(open) }}
    >
      <Glass anchor="side" />
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        data-nav-late={1300}
        aria-label={open ? "Zwiń menu" : "Rozwiń menu"}
        className="absolute top-[26px] -right-[13px] z-10 grid size-[26px] cursor-pointer place-items-center rounded-full bg-white text-ink shadow-[0_6px_14px_-4px_rgb(0_0_0/0.5)] after:absolute after:-inset-2.5"
      >
        <ChevronLeft
          aria-hidden
          className={cn("size-3.5 transition-transform duration-500 ease-soft", !open && "rotate-180")}
        />
      </button>

      <div className="flex h-full flex-col overflow-x-hidden overflow-y-auto p-3.5 [scrollbar-width:none]">
        <div className="mb-3 flex h-12 shrink-0 items-center gap-3">
          <span
            ref={logoRef}
            className="grid size-12 shrink-0 place-items-center rounded-[17px] bg-white text-ink"
          >
            <LogoMark className="size-7" />
          </span>
          <span className={cn("text-[17px] font-semibold", label)}>Budżet</span>
        </div>

        <button
          type="button"
          onClick={openPalette}
          aria-keyshortcuts="Control+K"
          title={open ? undefined : "Szukaj albo dodaj wpis (Ctrl K)"}
          data-nav-item
          className={cn(ROW, "mb-2 bg-white/12 text-white/90 hover:bg-white/20")}
        >
          <Search aria-hidden />
          <span className={label}>Szukaj, dodaj…</span>
          <kbd
            aria-hidden
            className={cn("ml-auto rounded-[7px] bg-white/16 px-1.5 py-0.5 font-sans text-xs font-medium", label)}
          >
            Ctrl K
          </kbd>
        </button>

        <nav ref={list} aria-label="Główne menu" className="relative flex flex-col gap-0.5">
          <span
            ref={pill}
            aria-hidden
            data-nav-late={620}
            className="absolute inset-x-0 top-0 h-11 rounded-2xl bg-white opacity-0 shadow-[0_10px_24px_-12px_rgb(0_0_0/0.6)] transition-transform duration-600 ease-spring"
          />
          {NAV_SECTIONS.map((section, i) => (
            <div key={section.label} className="contents">
              <h2
                className={
                  open
                    ? "flex h-[30px] items-end px-[15px] pb-1 text-[13px] font-medium whitespace-nowrap text-white/70"
                    : cn("mx-3.5 my-1.5 h-px overflow-hidden bg-white/20 text-[0px]", i === 0 && "invisible my-0")
                }
              >
                {section.label}
              </h2>
              {section.views.map((view) => {
                const current = view.id === active?.id;
                return (
                  <Link
                    key={view.id}
                    href={viewHref(view)}
                    aria-current={current ? "page" : undefined}
                    title={open ? undefined : view.label}
                    data-nav-item
                    className={cn(ROW, current ? "text-ink" : "text-white/90 hover:bg-white/15")}
                  >
                    <ViewIcon id={view.id} />
                    <span className={label}>{view.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-0.5 pt-3">
          <div data-nav-item className="flex h-11 shrink-0 items-center gap-3 px-2.5" title={login}>
            <span
              aria-hidden
              className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-[13px] font-semibold text-ink uppercase"
            >
              {login.charAt(0) || "?"}
            </span>
            <span className={cn("truncate text-[15px]", label)}>{login}</span>
          </div>
          <Bell
            open={open}
            className={cn(ROW, "text-white/90 hover:bg-white/15")}
            labelClassName={label}
          />
          <button
            type="button"
            onClick={signOut}
            title={open ? undefined : "Wyloguj"}
            data-nav-item
            className={cn(ROW, "text-white/90 hover:bg-white/15")}
          >
            <LogOut aria-hidden />
            <span className={label}>Wyloguj</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
