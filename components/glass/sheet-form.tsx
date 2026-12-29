"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Trash2, X } from "lucide-react";

import { glassButton } from "@/components/glass/button";
import { useKeyboardInset } from "@/lib/hooks/use-keyboard-inset";
import { cn } from "@/lib/utils";

/** Rozmiar okna z formularzem (klasa dla GlassDialog). */
export const FORM_SHEET =
  "m-0 h-dvh w-screen sm:m-auto sm:h-fit sm:w-[min(540px,calc(100vw-32px))] sm:rounded-[30px]";

/**
 * Układ w takim oknie: góra i dół stoją, przewija się środek. Na komputerze wysokość
 * musi być `auto`, bo okno samo mierzy treść: `h-full` Safari liczy wtedy jako 0
 * i okna nie widać.
 */
export const FORM_SHEET_BODY = "flex h-full max-h-dvh flex-col sm:h-auto sm:max-h-[88dvh]";

export interface SheetRemoval {
  /** Na przycisku potwierdzenia: „Usuń wpis”. */
  label: string;
  /** „Na pewno usunąć ten wpis?” */
  question: string;
  /** Pod pytaniem: co jeszcze trzeba wybrać albo wiedzieć przed usunięciem. */
  details?: ReactNode;
  onConfirm: () => void;
}

/** Tytuł okna i krzyżyk. */
export function SheetHeader({
  title,
  busy,
  onClose,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <header className="flex items-center justify-between gap-3 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-7 sm:pt-6">
      <h2 className="min-w-0 truncate text-xl font-semibold tracking-[-0.02em] wrap-break-word max-sm:leading-snug max-sm:whitespace-normal">{title}</h2>
      <button
        type="button"
        aria-label="Zamknij"
        disabled={busy}
        onClick={onClose}
        className="-mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink"
      >
        <X aria-hidden className="size-5" />
      </button>
    </header>
  );
}

/**
 * Szkielet formularza w oknie: tytuł, przewijana treść i stopka z błędem oraz
 * zapisem. Usuwanie prosi o potwierdzenie w tym samym miejscu.
 */
export function SheetForm({
  title,
  submitLabel,
  busy,
  error,
  removal,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  removal?: SheetRemoval;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [confirming, setConfirming] = useState(false);
  const keyboard = useKeyboardInset();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={handleSubmit} className={FORM_SHEET_BODY}>
      <SheetHeader title={title} busy={busy} onClose={onClose} />

      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-5 pt-3 pb-5 sm:px-7">
        {children}
      </div>

      <footer
        className="border-t border-ink-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7"
        style={keyboard ? { marginBottom: keyboard } : undefined}
      >
        {error && (
          <p role="alert" className="mb-3 text-[15px] font-medium text-danger">
            {error}
          </p>
        )}
        {removal && confirming ? (
          <div className="drop flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-[15px] font-medium">{removal.question}</p>
            {removal.details && <div className="basis-full pb-1">{removal.details}</div>}
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className={glassButton({ tone: "quiet" })}
            >
              Zostaw
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={removal.onConfirm}
              className={glassButton({ tone: "danger" })}
            >
              {busy ? "Usuwanie…" : removal.label}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2">
            {removal && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(true)}
                className={cn(glassButton({ tone: "quiet" }), "text-danger sm:mr-auto")}
              >
                <Trash2 aria-hidden />
                Usuń
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className={cn(glassButton(), "flex-1 sm:min-w-44 sm:flex-none")}
            >
              {busy ? "Zapisywanie…" : submitLabel}
            </button>
          </div>
        )}
      </footer>
    </form>
  );
}
