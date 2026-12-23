"use client";

import { Check } from "lucide-react";

import {
  ACCOUNT_COLORS,
  ACCOUNT_ICONS,
  defaultIcon,
  isAccountColor,
  isAccountIcon,
  type AccountColor,
  type AccountIcon,
} from "@/lib/account-style";
import type { AccountKind } from "@/lib/accounts";
import { cn } from "@/lib/utils";

const ICON_KEYS = Object.keys(ACCOUNT_ICONS).filter(isAccountIcon);
const COLOR_KEYS: (AccountColor | null)[] = [
  null,
  ...Object.keys(ACCOUNT_COLORS).filter(isAccountColor),
];

const ROUND =
  "grid size-10 cursor-pointer place-items-center rounded-full transition-shadow [&_svg]:size-[18px]";

/** Ikona i kolor konta. Bez wyboru ikona idzie za rodzajem konta. */
export function LookPicker({
  kind,
  icon,
  color,
  disabled,
  onChange,
}: {
  kind: AccountKind;
  icon: string | null;
  color: string | null;
  disabled: boolean;
  onChange: (look: { icon?: AccountIcon; color?: AccountColor | null }) => void;
}) {
  const shownIcon = isAccountIcon(icon) ? icon : defaultIcon(kind);
  const shownColor = isAccountColor(color) ? color : null;

  return (
    <>
      <fieldset disabled={disabled} className="grid min-w-0 gap-2">
        <legend className="mb-2 text-sm text-ink-soft">Ikona</legend>
        <div className="flex flex-wrap gap-2">
          {ICON_KEYS.map((key) => {
            const { icon: Icon, label } = ACCOUNT_ICONS[key];
            const active = key === shownIcon;
            return (
              <button
                key={key}
                type="button"
                aria-label={label}
                aria-pressed={active}
                onClick={() => onChange({ icon: key })}
                className={cn(
                  ROUND,
                  active
                    ? "bg-ink text-white"
                    : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
                )}
              >
                <Icon aria-hidden />
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset disabled={disabled} className="grid min-w-0 gap-2">
        <legend className="mb-2 text-sm text-ink-soft">Kolor</legend>
        <div className="flex flex-wrap gap-2">
          {COLOR_KEYS.map((key) => {
            const look = key && ACCOUNT_COLORS[key];
            const active = key === shownColor;
            return (
              <button
                key={key ?? "brak"}
                type="button"
                aria-label={look ? look.label : "Bez koloru"}
                aria-pressed={active}
                onClick={() => onChange({ color: key })}
                className={cn(
                  ROUND,
                  look ? !look.ink && "text-white" : "bg-white",
                  active
                    ? "shadow-[0_0_0_2px_#f8f6f3,0_0_0_4px_var(--ink)]"
                    : "shadow-[inset_0_0_0_1px_var(--ink-line)]"
                )}
                style={look ? { backgroundColor: look.hex } : undefined}
              >
                {active && <Check aria-hidden />}
              </button>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}
