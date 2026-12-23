"use client";

// Okno wpisu i Ctrl K, dostępne z każdego widoku. Stoi w powłoce; widoki
// otwierają je przez `useEntryEditor()`.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { deleteEntryAction, saveEntryAction } from "@/app/(app)/wpisy/actions";
import { useAnsweredSave } from "@/components/accounts/balance-question";
import { CommandPalette } from "@/components/entry/command-palette";
import { DictionaryStatus, useDictionary } from "@/components/entry/dictionary-provider";
import { EntryForm } from "@/components/entry/entry-form";
import { PiggyBreak } from "@/components/entry/piggy-break";
import { useFriendSheets } from "@/components/friends/friend-provider";
import { GlassDialog } from "@/components/glass/dialog";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import { useNotifications } from "@/components/notifications/notifications-provider";
import type { ActionResult } from "@/lib/action-result";
import { categoryOf, paidAmount, toGrosze, type Entry } from "@/lib/budget";
import { isPiggyBreak, valueForCategory } from "@/lib/categories";
import type { EntryFormValues } from "@/lib/entry-input";
import type { EntryDictionary } from "@/lib/entry-memory";
import { friendsOnly } from "@/lib/friends";
import { formatGrosze } from "@/lib/history-query";
import { warsawToday } from "@/lib/today";

interface EntryEditor {
  /** Nowy wpis, opcjonalnie z wypełnionymi polami; podany typ jest już wybrany. */
  openNew: (prefill?: Partial<EntryFormValues>) => void;
  openEdit: (entry: Entry) => void;
  openPalette: () => void;
}

const EntryContext = createContext<EntryEditor | null>(null);

export function useEntryEditor(): EntryEditor {
  const editor = useContext(EntryContext);
  if (!editor) throw new Error("useEntryEditor działa tylko wewnątrz <EntryProvider>.");
  return editor;
}

type Target =
  | { kind: "new"; prefill: Partial<EntryFormValues>; typeChosen?: boolean }
  | { kind: "edit"; entry: Entry };

const NO_DICTIONARY: EntryDictionary = { categories: [], memory: [], accounts: [] };

const blank = (today: string): EntryFormValues => ({
  amount: "",
  type: "wydatek",
  categoryValue: null,
  accountId: null,
  date: today,
  description: "",
});

function initialValues(target: Target, dictionary: EntryDictionary, today: string): EntryFormValues {
  if (target.kind === "new") return { ...blank(today), ...target.prefill };
  const { entry } = target;
  const category = categoryOf(entry, new Map(dictionary.categories.map((c) => [c.id, c])));
  return {
    // Kwota zapłacona: ta sama, co na wyciągu, także gdy część już wróciła.
    amount: formatGrosze(paidAmount(entry)),
    type: category?.type ?? "wydatek",
    categoryValue: category ? valueForCategory(category) : null,
    accountId: entry.account_id,
    date: entry.date.slice(0, 10),
    description: entry.description ?? "",
  };
}

export function EntryProvider({ children }: { children: ReactNode }) {
  const { dictionary, reload } = useDictionary();
  const { inbox, reload: reloadInbox } = useNotifications();
  const { openRequest } = useFriendSheets();
  const save = useAnsweredSave();
  // `key` wymusza świeży formularz i pustą paletę przy każdym otwarciu.
  const [form, setForm] = useState<{ key: number; open: boolean; target: Target }>({
    key: 0,
    open: false,
    target: { kind: "new", prefill: {} },
  });
  const [palette, setPalette] = useState({ key: 0, open: false });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const openForm = useCallback((target: Target) => {
    setToday(warsawToday());
    setPalette((p) => ({ ...p, open: false }));
    setForm((f) => ({ key: f.key + 1, open: true, target }));
  }, []);
  const closeForm = useCallback(() => setForm((f) => ({ ...f, open: false })), []);
  const openPalette = useCallback(() => {
    setToday(warsawToday());
    setPalette((p) => (p.open ? p : { key: p.key + 1, open: true }));
  }, []);
  const closePalette = useCallback(() => setPalette((p) => ({ ...p, open: false })), []);

  const editor = useMemo<EntryEditor>(
    () => ({
      openNew: (prefill = {}) =>
        openForm({ kind: "new", prefill, typeChosen: prefill.type !== undefined }),
      openEdit: (entry) => openForm({ kind: "edit", entry }),
      openPalette,
    }),
    [openForm, openPalette]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "k") return;
      // Przeglądarka ma pod Ctrl K pasek wyszukiwania.
      e.preventDefault();
      if (!form.open) openPalette();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [form.open, openPalette]);

  // Po zapisie: komunikat, zamknięcie okna i świeża pamięć opisów. Widok
  // odświeża sama akcja serwera.
  const finish = useCallback(
    ({ error, message, note }: ActionResult) => {
      if (error) return error;
      closeForm();
      toast.success(message, { description: note });
      void reload();
      return null;
    },
    [closeForm, reload]
  );

  const { target } = form;
  const entry = target.kind === "edit" ? target.entry : null;
  const entryId = entry?.id ?? null;

  const saveFromPalette = useCallback(
    async (values: EntryFormValues) => {
      closePalette();
      const saved = await save((answer) => saveEntryAction(null, values, answer));
      const error = saved && finish(saved.result);
      if (saved && !error) return;
      // Nieudany zapis albo „Wróć” nie mogą zgubić wpisanego tekstu.
      if (error) toast.error("Nie zapisano wpisu", { description: error });
      openForm({ kind: "new", prefill: values });
    },
    [closePalette, finish, openForm, save]
  );
  const editFromPalette = useCallback(
    (values: EntryFormValues) => openForm({ kind: "new", prefill: values }),
    [openForm]
  );

  const editedCategory =
    entry && dictionary
      ? dictionary.categories.find((c) => c.id === entry.category_id)
      : undefined;

  // „Wróć” z pytania o saldo zostawia formularz taki, jaki był.
  const submit = async (values: EntryFormValues) => {
    const saved = await save((answer) => saveEntryAction(entryId, values, answer));
    return saved && finish(saved.result);
  };
  const remove = async () => {
    const saved = await save((answer) => deleteEntryAction(entryId, answer));
    const error = saved && finish(saved.result);
    // Usunięcie cofa przelew albo zwroty, więc sprawa wraca do powiadomień.
    if (entry && (entry.friend_transfer_id !== null || toGrosze(entry.refunded) > 0)) {
      void reloadInbox();
    }
    return error;
  };

  // O zwrot prosi się za zapisany wydatek: z niego są tytuł i dzień.
  const canAsk = entry !== null && friendsOnly(inbox?.friends ?? []).length > 0;
  function askRefund() {
    if (!entry) return;
    closeForm();
    openRequest({
      title: entry.description?.trim() || (editedCategory?.name ?? ""),
      expenseDate: entry.date.slice(0, 10),
    });
  }

  return (
    <EntryContext.Provider value={editor}>
      {children}

      <GlassDialog
        open={form.open}
        onClose={closeForm}
        locked={busy}
        label={target.kind === "edit" ? "Edytuj wpis" : "Nowy wpis"}
        className={FORM_SHEET}
      >
        {form.key > 0 &&
          (dictionary && isPiggyBreak(editedCategory) ? (
            <PiggyBreak
              key={form.key}
              onClose={closeForm}
              onBusyChange={setBusy}
              onDelete={remove}
            />
          ) : dictionary ? (
            <EntryForm
              key={form.key}
              entry={entry}
              typeChosen={target.kind === "edit" || target.typeChosen === true}
              initial={initialValues(target, dictionary, today)}
              dictionary={dictionary}
              today={today}
              onClose={closeForm}
              onBusyChange={setBusy}
              onSubmit={submit}
              onDelete={remove}
              onAskRefund={canAsk ? askRefund : undefined}
            />
          ) : (
            <DictionaryStatus onClose={closeForm} />
          ))}
      </GlassDialog>

      <GlassDialog
        open={palette.open}
        onClose={closePalette}
        label="Szukaj albo dodaj wpis"
        className="mx-auto mt-[max(12px,12dvh)] mb-auto w-[min(600px,calc(100vw-24px))] rounded-[28px]"
      >
        {palette.key > 0 && (
          <CommandPalette
            key={palette.key}
            dictionary={dictionary ?? NO_DICTIONARY}
            today={today}
            onSave={(values) => void saveFromPalette(values)}
            onEdit={editFromPalette}
            onClose={closePalette}
          />
        )}
      </GlassDialog>
    </EntryContext.Provider>
  );
}
