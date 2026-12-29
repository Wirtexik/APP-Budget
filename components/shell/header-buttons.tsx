"use client";

import { Search } from "lucide-react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import { glassButton } from "@/components/glass/button";
import { RoundBell } from "@/components/notifications/bell";
import { cn } from "@/lib/utils";

/** Szukanie i dzwonek w rogu widoku na telefonie; na komputerze są w menu bocznym. */
export function HeaderButtons() {
  const { openPalette } = useEntryEditor();
  return (
    <div className="flex shrink-0 gap-2 md:hidden">
      <button
        type="button"
        onClick={openPalette}
        aria-label="Szukaj albo dodaj wpis"
        className={cn(glassButton({ tone: "light" }), "size-11 px-0 [&_svg]:size-5")}
      >
        <Search aria-hidden />
      </button>
      <RoundBell />
    </div>
  );
}
