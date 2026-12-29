import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ViewHeader } from "@/components/shell/view-header";
import { findView } from "@/lib/navigation";

export const metadata: Metadata = { title: "Ustawienia · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ViewHeader title="Ustawienia" description={findView("ustawienia")?.description} />
      {children}
    </>
  );
}
