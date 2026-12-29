"use client";

import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { ArrowLeftRight, ChevronDown } from "lucide-react";

import { AccountSelect } from "@/components/accounts/account-select";
import { useTransferForm } from "@/components/accounts/use-transfer-form";
import { glassButton } from "@/components/glass/button";
import { Field } from "@/components/glass/field";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { visibleAccounts, type Account } from "@/lib/accounts";
import { sanitizeAmountInput } from "@/lib/amount-input";
import { MAX_DESCRIPTION } from "@/lib/entry-input";
import { cn } from "@/lib/utils";

function TransferFields({ accounts, today }: { accounts: Account[]; today: string }) {
  const { values, set, notice, busy, submit } = useTransferForm({ transfer: null, accounts, today });
  const [more, setMore] = useState(false);
  const moreId = useId();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submit(false);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 grid gap-3">
      <div className="grid grid-cols-2 items-end gap-3 @min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))_auto] @max-[600px]:[&>label:nth-child(-n+2)]:col-span-2">
        <AccountSelect
          label="Z konta"
          accounts={accounts}
          value={values.from}
          disabled={busy}
          onChange={(from) => set({ from })}
        />
        <AccountSelect
          label="Na konto"
          accounts={accounts}
          value={values.to}
          disabled={busy}
          onChange={(to) => set({ to })}
        />
        <Field
          label="Kwota w zł"
          inputMode="decimal"
          autoComplete="off"
          placeholder="np. 200"
          value={values.amount}
          disabled={busy}
          onChange={(e) => set({ amount: sanitizeAmountInput(e.target.value) })}
        />
        <button
          type="submit"
          disabled={busy}
          className={cn(glassButton(), "h-[50px] rounded-2xl")}
        >
          <ArrowLeftRight aria-hidden />
          {busy ? "Zapisywanie…" : "Przelej"}
        </button>
      </div>

      {more && (
        <div id={moreId} className="drop grid grid-cols-2 gap-3 @min-[900px]:grid-cols-3 @max-[600px]:[&>label:last-child]:col-span-2">
          <Field
            label="Data"
            type="date"
            required
            value={values.date}
            disabled={busy}
            onChange={(e) => set({ date: e.target.value })}
          />
          <Field
            label="Opłata w zł"
            inputMode="decimal"
            autoComplete="off"
            placeholder="bez opłaty"
            value={values.fee}
            disabled={busy}
            onChange={(e) => set({ fee: sanitizeAmountInput(e.target.value) })}
          />
          <Field
            label="Opis"
            autoComplete="off"
            maxLength={MAX_DESCRIPTION}
            placeholder="np. Na wakacje"
            value={values.description}
            disabled={busy}
            onChange={(e) => set({ description: e.target.value })}
          />
        </div>
      )}

      {notice && (
        <div role="alert" className="drop flex flex-wrap items-center gap-3">
          <p className="text-[15px] font-medium text-danger">{notice.text}</p>
          {notice.confirm && (
            <button
              type="button"
              disabled={busy}
              onClick={() => submit(true)}
              className={glassButton({ tone: "light" })}
            >
              Zapisz mimo to
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        aria-expanded={more}
        aria-controls={moreId}
        onClick={() => setMore(!more)}
        className="hit-44 inline-flex h-9 cursor-pointer items-center gap-1.5 justify-self-start rounded-full text-sm font-medium underline-offset-4 hover:underline"
      >
        Data, opłata i opis
        <ChevronDown
          aria-hidden
          className={cn("size-4 transition-transform duration-300 ease-soft", more && "rotate-180")}
        />
      </button>
    </form>
  );
}

/** Transfer wprost w widoku Konta; ten sam zapis ma okno z Pulpitu. */
export function TransferCard({
  index,
  accounts,
  today,
}: {
  index: number;
  accounts: Account[];
  today: string;
}) {
  const ids = visibleAccounts(accounts).map(({ id }) => id);
  return (
    <section
      // Zawsze od nowego wiersza: obok ostatniego konta rozciągałby jego kartę.
      className={cn(
        SPAN.wide,
        "rise glow-card glass-card rounded-[26px] p-5 @min-[900px]:col-start-1 @max-[600px]:p-4"
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Transfer między kontami</h2>
      <p className="text-sm text-ink-soft">Nie liczy się jako wydatek ani przychód.</p>
      {ids.length > 1 ? (
        // Schowanie albo dodanie konta zmienia listy wyboru, więc formularz zaczyna od nowa.
        <TransferFields key={ids.join()} accounts={accounts} today={today} />
      ) : (
        <p className="mt-4 text-[15px]">Dodaj drugie konto, żeby przelewać między nimi.</p>
      )}
    </section>
  );
}
