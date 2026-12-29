import type { Viewport } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";

import { Shell } from "@/components/shell/shell";
import { requireSession } from "@/lib/server/session";
import { GLASS_VIEWPORT } from "@/lib/theme";
import { MENU_COOKIE, isMenuOpen } from "@/lib/ui-cookies";

export const viewport: Viewport = GLASS_VIEWPORT;

// Wspólny układ wszystkich widoków po zalogowaniu.
export default async function AppLayout({ children }: { children: ReactNode }) {
  const [{ user }, store] = await Promise.all([requireSession(), cookies()]);

  return (
    <Shell userId={user.id} login={user.login} menuOpen={isMenuOpen(store.get(MENU_COOKIE)?.value)}>
      {children}
    </Shell>
  );
}
