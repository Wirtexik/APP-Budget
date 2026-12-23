import type { ReactNode } from "react";

import { categoryStyle } from "@/lib/category-style";
import type { Payment } from "@/lib/dashboard";
import { shortSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Zaplanowana płatność albo wpływ na liście; `children` mówi, kiedy to będzie. */
export function PaymentRow({ payment, children }: { payment: Payment; children: ReactNode }) {
  const { title, category, amount } = payment;
  const Icon = categoryStyle(category).icon;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white/50 px-[13px] py-[9px]">
      <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span title={title} className="block truncate font-medium">
          {title}
        </span>
        <span className="block text-[13px] text-ink-soft">{children}</span>
      </span>
      <span
        className={cn("font-semibold whitespace-nowrap tabular-nums", amount > 0 && "text-positive")}
      >
        {shortSignedMoney(amount)}
      </span>
    </li>
  );
}
