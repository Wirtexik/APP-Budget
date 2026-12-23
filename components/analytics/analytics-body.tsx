"use client";

import type { ReactNode } from "react";

import { useAnalyticsNav } from "@/components/analytics/analytics-nav";
import { GlowArea } from "@/components/glass/glow";
import { GRID } from "@/components/glass/grid";
import { cn } from "@/lib/utils";

/** Siatka kart; blednie, gdy wczytuje się inny okres. */
export function AnalyticsBody({ children }: { children: ReactNode }) {
  const { pending } = useAnalyticsNav();
  return (
    <div
      aria-busy={pending}
      className={cn("transition-opacity duration-200", pending && "opacity-60")}
    >
      <GlowArea className={GRID}>{children}</GlowArea>
    </div>
  );
}
