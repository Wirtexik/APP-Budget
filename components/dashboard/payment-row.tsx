import type { ReactNode } from "react";

import { CategoryIcon } from "@/components/glass/category-icon";
import type { Payment } from "@/lib/dashboard";
import { shortSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Zaplanowana płatność albo wpływ na liście; `children` mówi, kiedy to będzie. */
export function PaymentRow({ payment, children }: { payment: Payment; children: ReactNode }) {
  const { title, category, amount } = payment;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white/50 px-[13px] py-[9px]">
      <CategoryIcon category={category} />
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
