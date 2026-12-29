import type { ReactNode } from "react";

import { CategoryIcon } from "@/components/glass/category-icon";
import {
  PHONE_AMOUNT,
  PHONE_DETAILS,
  PHONE_ICON,
  PHONE_NAME,
  PHONE_ROW,
  PHONE_TEXT,
} from "@/components/transactions/row-style";
import type { Payment } from "@/lib/dashboard";
import { shortSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Zaplanowana płatność albo wpływ na liście; `children` mówi, kiedy to będzie. */
export function PaymentRow({ payment, children }: { payment: Payment; children: ReactNode }) {
  const { title, category, amount } = payment;
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-2xl bg-white/50 px-[13px] py-[9px] @max-[600px]:min-h-[58px]",
        PHONE_ROW
      )}
    >
      <CategoryIcon category={category} className={PHONE_ICON} />
      <span className={cn("min-w-0 flex-1", PHONE_TEXT)}>
        <span title={title} className={cn("block truncate font-medium", PHONE_NAME)}>
          {title}
        </span>
        <span className={cn("block text-[13px] text-ink-soft", PHONE_DETAILS)}>{children}</span>
      </span>
      <span
        className={cn(
          "font-semibold whitespace-nowrap tabular-nums",
          PHONE_AMOUNT,
          amount > 0 && "text-positive"
        )}
      >
        {shortSignedMoney(amount)}
      </span>
    </li>
  );
}
