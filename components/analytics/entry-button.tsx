"use client";

import type { ReactNode } from "react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import type { Entry } from "@/lib/budget";
import { cn } from "@/lib/utils";

/** Wiersz, który po kliknięciu otwiera swój wpis. */
export function EntryButton({
  entry,
  className,
  children,
}: {
  entry: Entry;
  className: string;
  children: ReactNode;
}) {
  const { openEdit } = useEntryEditor();
  return (
    <button
      type="button"
      onClick={() => openEdit(entry)}
      className={cn("w-full cursor-pointer text-left", className)}
    >
      {children}
      <span className="sr-only">Edytuj</span>
    </button>
  );
}
