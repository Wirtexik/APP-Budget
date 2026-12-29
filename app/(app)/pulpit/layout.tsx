import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { FileUp } from "lucide-react";

import { AddEntryButton } from "@/components/entry/add-entry-button";
import { glassButton } from "@/components/glass/button";
import { ViewHeader } from "@/components/shell/view-header";
import { DAY_MONTH_YEAR, WEEKDAY, parseDateKey } from "@/lib/budget";
import { greeting, warsawToday } from "@/lib/today";

export const metadata: Metadata = { title: "Pulpit · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function DashboardLayout({
  children,
  platnosci,
}: {
  children: ReactNode;
  /** Liczba płatności do końca miesiąca (fragment `@platnosci`). */
  platnosci: ReactNode;
}) {
  const day = parseDateKey(warsawToday());
  const weekday = WEEKDAY.format(day);

  return (
    <>
      <ViewHeader
        title={greeting()}
        description={
          <>
            {weekday.charAt(0).toUpperCase() + weekday.slice(1)}, {DAY_MONTH_YEAR.format(day)}
            {platnosci}
          </>
        }
        actions={
          <>
            {/* Na telefonie prowadzi tam kafelek „Wczytaj wyciąg”. */}
            <Link href="/import" className={glassButton({ tone: "light", className: "max-md:hidden" })}>
              <FileUp aria-hidden />
              Import z banku
            </Link>
            <AddEntryButton />
          </>
        }
      />
      {children}
    </>
  );
}
