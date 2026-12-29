"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Okno na natywnym <dialog>: przeglądarka sama pilnuje fokusu, Esc i „Wstecz”
 * na Androidzie. Element z `data-autofocus` dostaje fokus po otwarciu.
 */
export function GlassDialog({
  open,
  onClose,
  label,
  locked = false,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** W trakcie zapisu okna nie da się zamknąć. */
  locked?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open === open) return;
    if (open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else {
      dialog.close();
    }
  }, [open]);

  // Kliknięcie w tło trafia w sam <dialog>, bo treść wypełnia go w całości. Liczy się też
  // miejsce wciśnięcia, żeby zaznaczanie tekstu wyprowadzone poza okno go nie zamykało.
  // Zamyka `click`, bo bez niego iPhone nie zgłasza dotknięcia tła.
  const pressedBackdrop = useRef(false);
  function onPress(e: MouseEvent<HTMLDialogElement>) {
    pressedBackdrop.current = e.target === e.currentTarget;
  }
  function onBackdrop(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === e.currentTarget && pressedBackdrop.current && !locked) e.currentTarget.close();
  }

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onCancel={(e) => locked && e.preventDefault()}
      onMouseDown={onPress}
      onClick={onBackdrop}
      className={cn("sheet", className)}
    >
      {children}
    </dialog>
  );
}
