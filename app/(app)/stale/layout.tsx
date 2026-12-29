import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NewRuleButton } from "@/components/recurring/new-rule-button";
import { ViewHeader } from "@/components/shell/view-header";

export const metadata: Metadata = { title: "Stałe płatności · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function RecurringLayout({
  children,
  najblizsza,
}: {
  children: ReactNode;
  /** „ · najbliższa jutro: Internet, 79 zł” (fragment `@najblizsza`). */
  najblizsza: ReactNode;
}) {
  return (
    <>
      <ViewHeader
        title="Stałe płatności"
        description={<>Rachunki, abonamenty i stałe wpływy{najblizsza}</>}
        actions={<NewRuleButton />}
      />
      {children}
    </>
  );
}
