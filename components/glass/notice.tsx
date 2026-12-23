import type { ReactNode } from "react";

/** Komunikat na środku karty: pusta lista albo błąd, opcjonalnie z przyciskiem. */
export function Notice({
  title,
  children,
  action,
  alert = false,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  /** Błąd – czytnik ekranu odczyta go od razu. */
  alert?: boolean;
}) {
  return (
    <section
      role={alert ? "alert" : undefined}
      className="glass-card grid justify-items-center gap-1.5 rounded-[26px] px-6 py-12 text-center"
    >
      <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <p className="max-w-md text-[15px] text-ink-soft">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}
