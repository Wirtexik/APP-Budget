"use client";

import { Plus } from "lucide-react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import { glassButton } from "@/components/glass/button";
import { cn } from "@/lib/utils";

/** „Dodaj wpis” w nagłówku widoku. Na telefonie jest „+” w dolnym pasku. */
export function AddEntryButton({ tone }: { tone?: "dark" | "white" }) {
  const { openNew } = useEntryEditor();
  return (
    <button type="button" onClick={() => openNew()} className={cn(glassButton({ tone }), "max-md:hidden")}>
      <Plus aria-hidden />
      Dodaj wpis
    </button>
  );
}
