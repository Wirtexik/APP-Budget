"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, ReceiptText } from "lucide-react";

import { alignAccountAction } from "@/app/(app)/konta/actions";
import { AccountIcon } from "@/components/accounts/account-icon";
import { SettlingList } from "@/components/accounts/settling-list";
import { useSave } from "@/components/accounts/use-save";
import { AmountField } from "@/components/glass/amount-field";
import { glassButton } from "@/components/glass/button";
import { SheetForm } from "@/components/glass/sheet-form";
import { parseBalance } from "@/lib/account-input";
import { pendingTotal, type AccountToAlign } from "@/lib/alignment";
import { formatDate, toGrosze, type Id } from "@/lib/budget";
import { EMPTY_QUERY, historyParams } from "@/lib/history-query";
import { money, signedMoney } from "@/lib/money";

// Saldo księgowe nie ma jeszcze płatności kartą, których bank nie rozliczył.
const hintFor = ({ kind }: AccountToAlign) =>
  kind === "gotowka"
    ? "Policz gotówkę i wpisz, ile jest."
    : "Przepisz z banku dostępne środki, a nie saldo księgowe.";

function resultText(typed: string, pending: number, account: AccountToAlign) {
  const entered = parseBalance(typed);
  if (entered === null) return hintFor(account);
  const target = toGrosze(entered) + pending;
  const difference = target - account.balance;
  if (difference === 0) return "Saldo się zgadza.";
  return pending === 0
    ? `Różnica: ${signedMoney(difference)}`
    : `Saldo w aplikacji będzie ${money(target)}`;
}

/**
 * „Wyrównaj saldo”: konto dostaje podaną kwotę i od dziś liczy się od niej.
 * W historii nic nie przybywa, więc dopisany później stary wpis nie zepsuje salda.
 */
export function BalanceForm({
  account,
  today,
  onEdit,
  onClose,
  onBusyChange,
}: {
  account: AccountToAlign;
  today: string;
  onEdit: () => void;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState<ReadonlySet<Id>>(new Set());
  const { busy, notice, clearNotice, run } = useSave({ onBusyChange, onDone: onClose });
  const entries = historyParams({ ...EMPTY_QUERY, accountId: account.id });

  return (
    <SheetForm
      title={account.name}
      submitLabel="Wyrównaj saldo"
      busy={busy}
      error={notice?.text ?? null}
      onSubmit={() => run(() => alignAccountAction(account.id, typed, [...pending]))}
      onClose={onClose}
    >
      <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-[inset_0_0_0_1px_var(--ink-line)]">
        <AccountIcon account={account} className={account.color ? undefined : "bg-ink/7"} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Saldo w aplikacji</span>
          <span className="block text-[13px] text-ink-soft">
            liczone od {formatDate(account.opening_date)}
          </span>
        </span>
        <span className="text-xl font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums">
          {money(account.balance)}
        </span>
      </div>

      <div className="grid gap-2">
        <AmountField
          signed
          showLabel
          label="Ile masz tam naprawdę?"
          value={typed}
          disabled={busy}
          onChange={(value) => {
            clearNotice();
            setTyped(value);
          }}
        />
        <p role="status" className="text-[15px] font-medium">
          {resultText(typed, pendingTotal(account.settling, pending), account)}
        </p>
      </div>

      {account.settling.length > 0 && (
        <SettlingList
          items={account.settling}
          today={today}
          pending={pending}
          disabled={busy}
          onChange={(next) => {
            clearNotice();
            setPending(next);
          }}
        />
      )}

      <p className="text-[13px] text-ink-soft">
        Od dziś saldo liczy się od tej kwoty. Wcześniejsze wpisy zostają w historii i raportach, ale
        już go nie zmieniają. Gdy dodasz coś jeszcze z dzisiejszą datą, aplikacja zapyta, czy było to
        przed wyrównaniem.
      </p>

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/transakcje?${entries}`}
          onClick={onClose}
          className={glassButton({ tone: "quiet" })}
        >
          <ReceiptText aria-hidden />
          Pokaż wpisy
        </Link>
        <button
          type="button"
          disabled={busy}
          onClick={onEdit}
          className={glassButton({ tone: "quiet" })}
        >
          <Pencil aria-hidden />
          Edytuj konto
        </button>
      </div>
    </SheetForm>
  );
}
