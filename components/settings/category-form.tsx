"use client";

import { useState } from "react";

import { deleteCategoryAction, saveCategoryAction } from "@/app/(app)/ustawienia/actions";
import { useSave } from "@/components/accounts/use-save";
import { TypeSwitch } from "@/components/entry/type-switch";
import { CategoryIcon } from "@/components/glass/category-icon";
import { ColorPicker } from "@/components/glass/color-picker";
import { Field, SHEET_INPUT, SelectField } from "@/components/glass/field";
import { IconPicker } from "@/components/glass/icon-picker";
import { SheetForm } from "@/components/glass/sheet-form";
import { TYPE_LABEL, toGrosze, type Category } from "@/lib/budget";
import type { CategoryInput } from "@/lib/category-input";
import { isUsed, moveQuestion, moveTargets, type CategoryItem } from "@/lib/category-settings";
import { CATEGORY_ICONS, categoryIconKey, type StyledCategory } from "@/lib/category-style";
import { MAX_CATEGORY_NAME } from "@/lib/entry-input";
import { shortMoney } from "@/lib/money";

function initialValues(item: CategoryItem | null): CategoryInput {
  const saved: StyledCategory | undefined = item?.category;
  return {
    name: item?.label ?? "",
    type: saved?.type ?? "wydatek",
    icon: saved?.icon ?? null,
    color: saved?.color ?? null,
  };
}

/** Nowa kategoria albo zmiana istniejącej. W domyślnej zmienia się tylko ikona i kolor. */
export function CategoryForm({
  item,
  categories,
  onClose,
  onBusyChange,
}: {
  /** null = nowa. */
  item: CategoryItem | null;
  categories: Category[];
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [values, setValues] = useState(() => initialValues(item));
  const [into, setInto] = useState("");
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });

  const set = (patch: Partial<CategoryInput>) => {
    clearNotice();
    setValues((v) => ({ ...v, ...patch }));
  };
  const preset = item !== null && !item.own;
  const used = item !== null && isUsed(item);

  return (
    <SheetForm
      title={item ? item.label : "Nowa kategoria"}
      submitLabel={item ? "Zapisz zmiany" : "Dodaj kategorię"}
      busy={busy}
      error={notice?.text ?? null}
      removal={
        item?.own
          ? {
              label: "Usuń kategorię",
              question: `Na pewno usunąć kategorię ${item.label}?`,
              details: (
                <RemovalDetails
                  item={item}
                  categories={categories}
                  into={into}
                  busy={busy}
                  onChange={(value) => {
                    clearNotice();
                    setInto(value);
                  }}
                />
              ),
              onConfirm: () => run(() => deleteCategoryAction(item.value, used ? into : null)),
            }
          : undefined
      }
      onSubmit={() => run(() => saveCategoryAction(item?.value ?? null, values))}
      onClose={onClose}
    >
      <div className="flex items-end gap-3">
        <CategoryIcon
          category={values}
          className="size-[50px] shadow-[inset_0_0_0_1px_var(--ink-line)] [&_svg]:size-[22px]"
        />
        {preset ? (
          <p className="min-w-0 flex-1 self-center text-[15px] text-ink-soft">
            To kategoria podstawowa, więc zmienisz tylko jej ikonę i kolor.
          </p>
        ) : (
          <div className="min-w-0 flex-1">
            <Field
              data-autofocus
              autoFocus
              label="Nazwa"
              className={SHEET_INPUT}
              autoComplete="off"
              maxLength={MAX_CATEGORY_NAME}
              placeholder="np. Siłownia"
              value={values.name}
              disabled={busy}
              onChange={(e) => set({ name: e.target.value })}
            />
          </div>
        )}
      </div>

      {!preset &&
        (used ? (
          <p className="text-[13px] text-ink-soft">
            {TYPE_LABEL[values.type]}. Rodzaj zmienisz tylko w kategorii bez wpisów i stałych
            płatności, bo inaczej zmieniłyby się salda.
          </p>
        ) : (
          <TypeSwitch
            label="Rodzaj kategorii"
            value={values.type}
            onChange={(next) => set({ type: next })}
          />
        ))}

      {/* Bez wyboru domyślna ma swoją ikonę, a własna metkę. */}
      <IconPicker
        icons={CATEGORY_ICONS}
        value={categoryIconKey(values)}
        disabled={busy}
        onChange={(icon) => set({ icon })}
      />
      <ColorPicker value={values.color} disabled={busy} onChange={(color) => set({ color })} />
    </SheetForm>
  );
}

/** Przed usunięciem: dokąd przenieść wpisy i co zniknie razem z kategorią. */
function RemovalDetails({
  item,
  categories,
  into,
  busy,
  onChange,
}: {
  item: CategoryItem;
  categories: Category[];
  into: string;
  busy: boolean;
  onChange: (into: string) => void;
}) {
  const limit = item.limit ? ` Jej limit ${shortMoney(toGrosze(item.limit))} też zniknie.` : "";
  return (
    <div className="grid gap-2.5">
      {isUsed(item) && (
        <SelectField
          label={moveQuestion(item)}
          className={SHEET_INPUT}
          value={into}
          disabled={busy}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="" disabled>
            Wybierz kategorię
          </option>
          {moveTargets(categories, item).map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
      <p className="text-[13px] text-ink-soft">Tego nie da się cofnąć.{limit}</p>
    </div>
  );
}
