"use client";

import { sheetChip } from "@/components/glass/chip";
import type { Id } from "@/lib/budget";
import type { Friend } from "@/lib/friends";

/** Znajomy jako przycisk. Jedyny jest wybrany od razu (patrz `friend-provider.tsx`). */
export function FriendPicker({
  label,
  friends,
  value,
  disabled,
  onChange,
}: {
  label: string;
  friends: Friend[];
  value: Id | null;
  disabled: boolean;
  onChange: (id: Id) => void;
}) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 grid-cols-1 gap-2">
      <legend className="mb-2 text-sm text-ink-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {friends.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === value}
            onClick={() => onChange(id)}
            className={sheetChip(id === value)}
          >
            <span className="truncate">{name}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
