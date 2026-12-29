import type { Metadata, Viewport } from "next";

import { Scene } from "@/components/glass/scene";
import { LoginForm } from "@/components/login/login-form";
import { StartWarmup } from "@/components/start/start-warmup";
import { GLASS_VIEWPORT } from "@/lib/theme";

export const metadata: Metadata = { title: "Logowanie · Budżet" };
export const viewport: Viewport = GLASS_VIEWPORT;

// Zalogowanego użytkownika proxy.ts kieruje stąd od razu na Pulpit.
export default function LoginPage() {
  return (
    <main
      data-ui="glass"
      className="fixed inset-0 grid place-items-center overflow-y-auto p-4"
    >
      <Scene />
      <StartWarmup />
      <LoginForm />
    </main>
  );
}
