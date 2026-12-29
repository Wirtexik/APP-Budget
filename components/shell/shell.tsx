"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { BalanceQuestionProvider } from "@/components/accounts/balance-question";
import { MissedEntries } from "@/components/accounts/missed-entries";
import { TransferProvider } from "@/components/accounts/transfer-provider";
import { BudgetProvider } from "@/components/budgets/budget-provider";
import { DictionaryProvider } from "@/components/entry/dictionary-provider";
import { EntryProvider } from "@/components/entry/entry-provider";
import { FriendProvider } from "@/components/friends/friend-provider";
import { Glass } from "@/components/glass/glass";
import { Scene } from "@/components/glass/scene";
import { NotificationsPanel } from "@/components/notifications/notifications-panel";
import { NotificationsProvider } from "@/components/notifications/notifications-provider";
import { RecurringProvider } from "@/components/recurring/recurring-provider";
import { Dock } from "@/components/shell/dock";
import { SideNav, sideNavWidth } from "@/components/shell/side-nav";
import { useDueRecurring } from "@/components/shell/use-due-recurring";
import { useSignedOutRedirect } from "@/components/shell/use-signed-out-redirect";
import { revealShell } from "@/components/start/reveal-shell";
import type { Id } from "@/lib/budget";
import { activeView } from "@/lib/navigation";
import { MENU_COOKIE, saveUiCookie } from "@/lib/ui-cookies";

// Powłoka wersji 2.0: tło, menu (z boku albo na dole) i szklana tafla
// z widokiem. Przewija się tafla, nie strona.
export function Shell({
  userId,
  login,
  menuOpen,
  children,
}: {
  userId: Id;
  login: string;
  menuOpen: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const active = activeView(pathname);
  const [open, setOpen] = useState(menuOpen);

  const root = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLElement>(null);
  const logo = useRef<HTMLSpanElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useSignedOutRedirect();
  useDueRecurring();

  useLayoutEffect(() => {
    if (!root.current) return;
    return revealShell({ root: root.current, side: side.current, logo: logo.current });
  }, []);

  // Next przewija do góry okno, a u nas przewija się tafla.
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [pathname]);

  function toggleMenu() {
    saveUiCookie(MENU_COOKIE, !open);
    setOpen(!open);
  }

  return (
    // `clip`, nie `hidden`: ukryty nadmiar przeglądarka umie przewinąć sama (np. przy wejściu
    // w pole), a wtedy cała powłoka zostawała przesunięta.
    <div ref={root} data-ui="glass" className="fixed inset-0 overflow-clip">
      <Scene />
      <DictionaryProvider>
        <BalanceQuestionProvider>
          <MissedEntries />
          <NotificationsProvider userId={userId}>
            <FriendProvider>
              <EntryProvider>
                <TransferProvider>
                  <BudgetProvider>
                    <RecurringProvider>
                      <div className="absolute inset-0 flex flex-col-reverse gap-2.5 pt-(--shell-top) pr-(--shell-right) pb-(--shell-bottom) pl-(--shell-left) md:flex-row md:gap-4">
                        <SideNav
                          ref={side}
                          logoRef={logo}
                          login={login}
                          active={active}
                          open={open}
                          onToggle={toggleMenu}
                        />
                        <Dock login={login} active={active} />
                        <main className="relative isolate min-h-0 min-w-0 flex-1 rounded-[28px] shadow-[0_40px_80px_-40px_rgb(20_18_15/0.55)] md:rounded-[34px]">
                          <Glass anchor="panel" />
                          <div
                            ref={scroller}
                            // `relative`: napisy tylko dla czytnika ekranu przewijają się z treścią.
                            className="@container relative scroll-thin h-full overflow-x-hidden overflow-y-auto rounded-[inherit]"
                          >
                            <div className="p-[clamp(18px,2.6cqi,34px)]">{children}</div>
                          </div>
                        </main>
                      </div>
                      <NotificationsPanel menuWidth={sideNavWidth(open)} />
                    </RecurringProvider>
                  </BudgetProvider>
                </TransferProvider>
              </EntryProvider>
            </FriendProvider>
          </NotificationsProvider>
        </BalanceQuestionProvider>
      </DictionaryProvider>
    </div>
  );
}
