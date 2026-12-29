import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AnalyticsNav } from "@/components/analytics/analytics-nav";
import { PeriodControls } from "@/components/analytics/period-controls";
import { ViewHeader } from "@/components/shell/view-header";
import { findView } from "@/lib/navigation";

export const metadata: Metadata = { title: "Analityka · Budżet" };

// Nagłówek jest w układzie, więc stoi w miejscu, gdy karty się wczytują.
export default function AnalyticsLayout({ children }: { children: ReactNode }) {
  return (
    <AnalyticsNav>
      <ViewHeader
        title="Analityka"
        description={findView("analityka")?.description}
        actions={<PeriodControls />}
      />
      {children}
    </AnalyticsNav>
  );
}
