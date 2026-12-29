"use client";

// Okna stałych płatności, dostępne z każdego widoku. Stoją w powłoce; widoki otwierają je
// przez `useRecurringEditor()`.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { DictionaryStatus, useDictionary } from "@/components/entry/dictionary-provider";
import { GlassDialog } from "@/components/glass/dialog";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import { PaySheet } from "@/components/recurring/pay-sheet";
import { RuleForm } from "@/components/recurring/rule-form";
import type { Entry } from "@/lib/budget";
import type { RuleFormValues } from "@/lib/recurring-input";
import type { NamedRule, Rule } from "@/lib/recurring-plan";
import { warsawToday } from "@/lib/today";

interface RecurringEditor {
  /** Nowa stała płatność, opcjonalnie z wypełnionymi polami; podany typ jest już wybrany. */
  openNewRule: (prefill?: Partial<RuleFormValues>) => void;
  openRule: (rule: Rule) => void;
  /** „Zapłacone”: najbliższy termin z prawdziwym dniem. `last` – ostatni wpis tej płatności. */
  openPay: (view: NamedRule, last: Entry | undefined) => void;
}

type Sheet =
  | { kind: "rule"; rule: Rule | null; prefill: Partial<RuleFormValues> }
  | { kind: "pay"; view: NamedRule; last: Entry | undefined };

const RecurringContext = createContext<RecurringEditor | null>(null);

export function useRecurringEditor(): RecurringEditor {
  const editor = useContext(RecurringContext);
  if (!editor) throw new Error("useRecurringEditor działa tylko wewnątrz <RecurringProvider>.");
  return editor;
}

/** Nazwa okna dla czytnika ekranu. */
function labelOf(sheet: Sheet) {
  if (sheet.kind === "pay") return `Zapisz płatność ${sheet.view.title}`;
  return sheet.rule ? "Edytuj stałą płatność" : "Nowa stała płatność";
}

export function RecurringProvider({ children }: { children: ReactNode }) {
  const { dictionary } = useDictionary();
  // `key` wymusza świeży formularz przy każdym otwarciu.
  const [state, setState] = useState<{ key: number; open: boolean; sheet: Sheet }>({
    key: 0,
    open: false,
    sheet: { kind: "rule", rule: null, prefill: {} },
  });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback((sheet: Sheet) => {
    setToday(warsawToday());
    setState(({ key }) => ({ key: key + 1, open: true, sheet }));
  }, []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const editor = useMemo<RecurringEditor>(
    () => ({
      openNewRule: (prefill = {}) => open({ kind: "rule", rule: null, prefill }),
      openRule: (rule) => open({ kind: "rule", rule, prefill: {} }),
      openPay: (view, last) => open({ kind: "pay", view, last }),
    }),
    [open]
  );

  const { sheet } = state;
  const common = { today, onClose: close, onBusyChange: setBusy };

  return (
    <RecurringContext.Provider value={editor}>
      {children}
      <GlassDialog
        open={state.open}
        onClose={close}
        locked={busy}
        label={labelOf(sheet)}
        className={FORM_SHEET}
      >
        {state.key > 0 &&
          (!dictionary ? (
            <DictionaryStatus onClose={close} />
          ) : sheet.kind === "pay" ? (
            <PaySheet
              key={state.key}
              view={sheet.view}
              last={sheet.last}
              accounts={dictionary.accounts}
              {...common}
            />
          ) : (
            <RuleForm
              key={state.key}
              rule={sheet.rule}
              prefill={sheet.prefill}
              dictionary={dictionary}
              {...common}
            />
          ))}
      </GlassDialog>
    </RecurringContext.Provider>
  );
}
