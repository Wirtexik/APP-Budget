"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown, Pencil, Repeat } from "lucide-react";

import { useEntryEditor } from "@/components/entry/entry-provider";
import { CategoryIcon } from "@/components/glass/category-icon";
import { TOUCH_WRAP } from "@/components/glass/grid";
import {
  COMPACT_ROW,
  COMPACT_TEXT,
  PHONE_AMOUNT,
  PHONE_DETAILS,
  PHONE_ICON,
  PHONE_NAME,
  PHONE_ROW,
  PHONE_TEXT,
  ROW,
  ROW_BUTTON,
  ROW_ITEM,
  ROW_PENCIL,
  ROW_TEXT,
} from "@/components/transactions/row-style";
import { findAccount, type Account } from "@/lib/accounts";
import { money, signedMoney } from "@/lib/money";
import { paidAmount, pluralEntries, toGrosze, type Category, type Id } from "@/lib/budget";
import { groupDescription, groupTitle, signedTotal, type EntryGroup } from "@/lib/entry-groups";
import { friendLinkText } from "@/lib/friend-transfers";
import { savedLabel } from "@/lib/today";
import { cn } from "@/lib/utils";

// Wiersz listy; kliknięcie otwiera edycję. Kilka takich samych wpisów to jeden
// wiersz z sumą i „×3”: kliknięcie rozwija listę, a w niej każdy edytuje się osobno.
export function EntryRow({
  group,
  category,
  accounts,
  when,
  compact = false,
  moveKey,
}: {
  group: EntryGroup;
  category: Category | undefined;
  accounts: Account[];
  /** Dzień w wierszu, gdy lista nie ma nagłówków dni (sortowanie po kwocie, Pulpit). */
  when?: string;
  /** Wąska karta: bez kategorii, którą pokazuje ikona, a długi tekst w dwóch liniach. */
  compact?: boolean;
  /** Kalendarz: po tym kluczu poznaje wiersz, który ktoś przeciąga. */
  moveKey?: string;
}) {
  const { openEdit } = useEntryEditor();
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const count = group.entries.length;
  const many = count > 1;
  const [first] = group.entries;

  const description = groupDescription(group);
  const title = groupTitle(group, category);
  const accountOf = (id: Id | null) => findAccount(accounts, id)?.name;
  // Takie same wpisy mogą być z różnych kont, np. „Revolut, Gotówka”.
  const from = [...new Set(group.entries.map((entry) => accountOf(entry.account_id)))]
    .filter(Boolean)
    .join(", ");
  // Wpis ze zwrotem albo z przelewu ze znajomym nie łączy się z innymi, więc jest pierwszy.
  const returned = toGrosze(first.refunded);
  const subtitle = [
    description && !compact && (category?.name ?? "Bez kategorii"),
    when,
    from,
    first.friend && friendLinkText(first.friend),
    returned > 0 && `wróciło ${money(returned)} z ${money(paidAmount(first))}`,
  ].filter(Boolean);
  const recurring = group.entries.some((t) => t.recurring_rule_id !== null);

  /** `mark` – ołówek albo strzałka; w wąskiej karcie schodzi niżej razem z kwotą. */
  const content = (mark: ReactNode) => (
    <>
      <CategoryIcon category={category} className={compact ? undefined : PHONE_ICON} />
      <span className={compact ? COMPACT_TEXT : cn(ROW_TEXT, PHONE_TEXT)}>
        <span
          className={
            compact
              ? "block leading-tight *:inline"
              : cn("flex items-center gap-2 @max-[600px]:block @max-[600px]:*:inline", PHONE_NAME)
          }
        >
          <span className={cn("font-medium", !compact && "truncate touch:whitespace-normal")}>{title}</span>
          {/* Twarda spacja: licznik nie może zostać sam w następnej linii. */}
          {(many || recurring) &&
            (compact ? "\u00a0" : <span className="hidden">{"\u00a0"}</span>)}
          {many && (
            <span className="shrink-0 rounded-[9px] bg-ink px-[7px] py-px text-[13px] font-semibold whitespace-nowrap text-white">
              <span aria-hidden>×{count}</span>
              <span className="sr-only">
                {count} {pluralEntries(count)}
              </span>
            </span>
          )}
          {recurring && (
            <Repeat role="img" aria-label="Ze zlecenia stałego" className="size-3.5 shrink-0 text-ink-soft" />
          )}
        </span>
        {subtitle.length > 0 && (
          <span
            className={cn(
              "block text-[13px] text-ink-soft",
              compact ? "leading-snug" : ["truncate", PHONE_DETAILS]
            )}
          >
            {/* Twarda spacja: kropka nie może zaczynać następnej linii. */}
            {subtitle.join("\u00a0· ")}
          </span>
        )}
      </span>
      <span className={cn("ml-auto flex items-center gap-3", !compact && PHONE_AMOUNT)}>
        <span
          className={cn(
            "font-semibold whitespace-nowrap tabular-nums",
            group.type === "przychod" && "text-positive"
          )}
        >
          {/* Wpis bez kategorii nie jest ani wydatkiem, ani przychodem – bez znaku. */}
          {group.type ? signedMoney(signedTotal(group)) : money(group.total)}
        </span>
        {mark}
      </span>
    </>
  );

  if (!many) {
    return (
      <li className={ROW_ITEM}>
        <button
          type="button"
          data-move={moveKey}
          onClick={() => openEdit(first)}
          className={cn("group", ROW, ROW_BUTTON, compact ? COMPACT_ROW : PHONE_ROW)}
        >
          {content(
            // Ołówek zajmuje to samo miejsce co strzałka, więc kwoty stoją w jednej kolumnie.
            // Na telefonie nie ma kursora, więc nie ma też ołówka.
            <span
              className={
                compact
                  ? "sr-only"
                  : "-ml-1 grid size-[18px] place-items-center @max-[600px]:sr-only"
              }
            >
              <Pencil aria-hidden className={ROW_PENCIL} />
              <span className="sr-only">Edytuj</span>
            </span>
          )}
        </button>
      </li>
    );
  }

  return (
    <li className={ROW_ITEM}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        data-move={moveKey}
        onClick={() => setOpen(!open)}
        className={cn(ROW, ROW_BUTTON, compact ? COMPACT_ROW : PHONE_ROW)}
      >
        {content(
          <ChevronDown
            aria-hidden
            className={cn(
              "-ml-1 size-[18px] shrink-0 text-ink-soft transition-transform duration-300 ease-soft",
              open && "rotate-180"
            )}
          />
        )}
      </button>
      {open && (
        <ul id={detailsId} className="drop border-t border-ink-line pr-3.5 pb-1 pl-4 text-sm sm:ml-[62px] sm:pl-0">
          {group.entries.map((entry, i) => (
            <li key={entry.id} className="border-b border-ink-line">
              <button
                type="button"
                onClick={() => openEdit(entry)}
                className="group -mx-2 flex min-h-11 w-[calc(100%+16px)] cursor-pointer items-center gap-3 rounded-xl px-2 text-left hover:bg-white/50 @max-[600px]:py-1.5"
              >
                <span className="w-14 shrink-0">Wpis {count - i}</span>
                <span className={cn("min-w-0 flex-1 truncate text-ink-soft", TOUCH_WRAP)}>
                  {[accountOf(entry.account_id), savedLabel(entry.created_at, entry.date)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <Pencil aria-hidden className={cn(ROW_PENCIL, "@max-[600px]:hidden")} />
                <span className="font-medium whitespace-nowrap tabular-nums">
                  {money(toGrosze(entry.amount))}
                </span>
                <span className="sr-only">Edytuj</span>
              </button>
            </li>
          ))}
          <li className="flex items-baseline gap-3 py-2 text-ink-soft">
            <span className="flex-1">
              {count} {pluralEntries(count)}
            </span>
            <span className="whitespace-nowrap tabular-nums">
              średnio {money(Math.round(group.total / count))}
            </span>
          </li>
        </ul>
      )}
    </li>
  );
}
