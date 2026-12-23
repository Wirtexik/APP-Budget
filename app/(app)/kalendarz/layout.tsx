import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AccountFilter } from "@/components/calendar/account-filter";
import { CalendarNav } from "@/components/calendar/calendar-nav";
import { MonthStepper } from "@/components/calendar/month-stepper";
import { AddEntryButton } from "@/components/entry/add-entry-button";
import { ViewHeader } from "@/components/shell/view-header";

export const metadata: Metadata = { title: "Kalendarz · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy miesiąc się wczytuje.
export default function CalendarLayout({
  children,
  zaplanowane,
}: {
  children: ReactNode;
  /** „Przed Tobą 3 płatności na 275 zł do końca miesiąca” (fragment `@zaplanowane`). */
  zaplanowane: ReactNode;
}) {
  return (
    <CalendarNav>
      <ViewHeader
        title="Kalendarz"
        description={zaplanowane}
        actions={
          <>
            <MonthStepper />
            <AccountFilter />
            <AddEntryButton />
          </>
        }
      />
      {children}
    </CalendarNav>
  );
}
