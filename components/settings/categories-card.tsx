"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { Card } from "@/components/analytics/card";
import { glassButton } from "@/components/glass/button";
import { CategoryIcon } from "@/components/glass/category-icon";
import { GlassDialog } from "@/components/glass/dialog";
import { SPAN, TOUCH_WRAP } from "@/components/glass/grid";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import { CategoryForm } from "@/components/settings/category-form";
import { ROW, ROW_BUTTON, ROW_ITEM, ROW_TEXT } from "@/components/transactions/row-style";
import type { Category, CategoryType } from "@/lib/budget";
import {
  categoryItems,
  usageLabel,
  type CategoryItem,
  type UsageRow,
} from "@/lib/category-settings";
import { cn } from "@/lib/utils";

const GROUPS: { type: CategoryType; title: string }[] = [
  { type: "wydatek", title: "Wydatki" },
  { type: "przychod", title: "Przychody" },
];

interface Sheet {
  /** Wymusza świeży formularz przy każdym otwarciu. */
  key: number;
  open: boolean;
  /** null = nowa kategoria. */
  item: CategoryItem | null;
}

/** Wszystkie kategorie; kliknięcie otwiera zmianę nazwy, ikony i koloru oraz usuwanie. */
export function CategoriesCard({
  index,
  categories,
  usage,
}: {
  index: number;
  categories: Category[];
  usage: UsageRow[];
}) {
  const [sheet, setSheet] = useState<Sheet>({ key: 0, open: false, item: null });
  const [busy, setBusy] = useState(false);

  const open = (item: CategoryItem | null) =>
    setSheet((s) => ({ key: s.key + 1, open: true, item }));
  const close = () => setSheet((s) => ({ ...s, open: false }));

  return (
    <>
      <Card
        index={index}
        span={SPAN.wide}
        title="Kategorie"
        note="Kliknij kategorię, żeby ją zmienić"
        aside={
          <button type="button" onClick={() => open(null)} className={glassButton()}>
            <Plus aria-hidden />
            Nowa kategoria
          </button>
        }
      >
        {GROUPS.map(({ type, title }) => (
          <div key={type} className="mt-5">
            <h3 className="mb-2 text-[15px] font-medium text-ink-soft">{title}</h3>
            <ul className="grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2">
              {categoryItems(categories, usage, type).map((item) => (
                <li key={item.value} className={ROW_ITEM}>
                  <button
                    type="button"
                    onClick={() => open(item)}
                    className={cn(ROW, ROW_BUTTON)}
                  >
                    <CategoryIcon category={item.category} />
                    <span className={ROW_TEXT}>
                      <span title={item.label} className={cn("block truncate font-medium", TOUCH_WRAP)}>
                        {item.label}
                      </span>
                      <span className="block text-[13px] text-ink-soft">{usageLabel(item)}</span>
                    </span>
                    <span className="sr-only">Edytuj</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Card>

      <GlassDialog
        open={sheet.open}
        onClose={close}
        locked={busy}
        label={sheet.item?.label ?? "Nowa kategoria"}
        className={FORM_SHEET}
      >
        {sheet.key > 0 && (
          <CategoryForm
            key={sheet.key}
            item={sheet.item}
            categories={categories}
            onClose={close}
            onBusyChange={setBusy}
          />
        )}
      </GlassDialog>
    </>
  );
}
