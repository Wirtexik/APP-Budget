"use client";

// Okno konta w widoku Konta: nowe konto, a po kliknięciu istniejącego wyrównanie
// salda i stamtąd edycja. Widok otwiera je przez `useAccountEditor()`.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { AccountForm } from "@/components/accounts/account-form";
import { BalanceForm } from "@/components/accounts/balance-form";
import { GlassDialog } from "@/components/glass/dialog";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import type { AccountToAlign } from "@/lib/alignment";
import { warsawToday } from "@/lib/today";

interface AccountEditor {
  openNew: () => void;
  openAccount: (account: AccountToAlign) => void;
}

const AccountContext = createContext<AccountEditor | null>(null);

export function useAccountEditor(): AccountEditor {
  const editor = useContext(AccountContext);
  if (!editor) throw new Error("useAccountEditor działa tylko wewnątrz <AccountEditorProvider>.");
  return editor;
}

interface Sheet {
  /** Wymusza świeży formularz przy każdym otwarciu. */
  key: number;
  open: boolean;
  /** null = nowe konto. */
  account: AccountToAlign | null;
  editing: boolean;
}

export function AccountEditorProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<Sheet>({ key: 0, open: false, account: null, editing: false });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback((account: AccountToAlign | null) => {
    setToday(warsawToday());
    setSheet((s) => ({ key: s.key + 1, open: true, account, editing: account === null }));
  }, []);
  const close = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);
  const editor = useMemo<AccountEditor>(
    () => ({ openNew: () => open(null), openAccount: open }),
    [open]
  );

  const { key, account, editing } = sheet;
  const common = { onClose: close, onBusyChange: setBusy };

  return (
    <AccountContext.Provider value={editor}>
      {children}
      <GlassDialog
        open={sheet.open}
        onClose={close}
        locked={busy}
        label={account?.name ?? "Nowe konto"}
        className={FORM_SHEET}
      >
        {key > 0 &&
          (account && !editing ? (
            <BalanceForm
              key={key}
              account={account}
              today={today}
              onEdit={() => setSheet((s) => ({ ...s, editing: true }))}
              {...common}
            />
          ) : (
            <AccountForm key={key} account={account} today={today} {...common} />
          ))}
      </GlassDialog>
    </AccountContext.Provider>
  );
}
