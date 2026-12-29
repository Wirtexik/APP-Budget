import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NewGoalButton } from "@/components/budgets/new-goal-button";
import { NewLimitButton } from "@/components/budgets/new-limit-button";
import { PHONE_ACTION } from "@/components/shell/phone-action";
import { ViewHeader } from "@/components/shell/view-header";
import { monthAndYear } from "@/lib/dashboard";
import { warsawToday } from "@/lib/today";

export const metadata: Metadata = { title: "Budżety i cele · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function BudgetsLayout({
  children,
  wykorzystanie,
}: {
  children: ReactNode;
  /** „ · wykorzystano 86% limitów” (fragment `@wykorzystanie`). */
  wykorzystanie: ReactNode;
}) {
  return (
    <>
      <ViewHeader
        title="Budżety i cele"
        description={
          <>
            {monthAndYear(warsawToday())}
            {wykorzystanie}
          </>
        }
        actions={
          <>
            <NewGoalButton className={PHONE_ACTION} />
            <NewLimitButton className={PHONE_ACTION} />
          </>
        }
      />
      {children}
    </>
  );
}
