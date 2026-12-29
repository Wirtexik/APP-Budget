"use client";

import { removeRefundAction } from "@/app/(app)/znajomi/actions";
import { useSave } from "@/components/accounts/use-save";
import { glassButton } from "@/components/glass/button";
import { findAccount, type Account } from "@/lib/accounts";
import { toGrosze } from "@/lib/budget";
import { money } from "@/lib/money";
import { longDate } from "@/lib/piggy-bank";
import { refundTitle, type RefundDetails } from "@/lib/refunds";

/** Przyjęty zwrot. Zmiana konta albo wydatku to cofnięcie i przyjęcie jeszcze raz. */
export function RefundSheet({
  refund,
  accounts,
  today,
  onDone,
  onClose,
  onBusyChange,
}: {
  refund: RefundDetails;
  accounts: Account[];
  today: string;
  onDone: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { busy, notice, run } = useSave({ onBusyChange, onDone });
  const amount = money(toGrosze(refund.amount));
  const details = [
    refund.friend,
    findAccount(accounts, refund.account_id)?.name,
    longDate(refund.date, today),
  ].filter(Boolean);

  return (
    <div className="grid gap-5 p-6 sm:p-7">
      <header className="grid gap-1">
        <h2 data-autofocus data-bare tabIndex={-1} className="text-xl font-semibold tracking-[-0.02em]">
          {refundTitle(refund)}
        </h2>
        <p className="text-[15px] text-ink-soft">{details.join(" · ")}</p>
      </header>
      <p className="text-[36px] leading-tight font-semibold tracking-[-0.04em] tabular-nums">
        {amount}
      </p>
      <p className="text-[15px] text-ink-soft">
        O tyle obniżył się koszt wydatku, więc zwrot nie jest przychodem. Cofnięcie przywróci
        poprzedni koszt
        {refund.friend_transfer_id
          ? ", a przelew znów będzie czekał na Twoją decyzję. Tak zmienisz też konto albo wydatek."
          : "."}
      </p>
      {notice && (
        <p role="alert" className="text-[15px] font-medium text-danger">
          {notice.text}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run((answer) => removeRefundAction(refund.id, answer))}
          className={glassButton({ tone: "quiet", className: "text-danger sm:mr-auto" })}
        >
          {busy ? "Cofanie…" : "Cofnij zwrot"}
        </button>
        <button type="button" disabled={busy} onClick={onClose} className={glassButton()}>
          Zamknij
        </button>
      </div>
    </div>
  );
}
