import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ViewHeader } from "@/components/shell/view-header";

export const metadata: Metadata = { title: "Transakcje · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy lista się wczytuje.
export default function TransactionsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ViewHeader title="Transakcje" description="Cała historia, od najnowszych wpisów." />
      {children}
    </>
  );
}
