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

import { deleteEntryAction, saveEntryAction, type ActionResult } from "@/app/(app)/wpisy/actions";
import { CommandPalette } from "@/components/entry/command-palette";
import { EntryForm } from "@/components/entry/entry-form";
import { PiggyBreak } from "@/components/entry/piggy-break";
import { glassButton } from "@/components/glass/button";
import { GlassDialog } from "@/components/glass/dialog";
import { categoryOf, type Transaction } from "@/lib/budget";
import { isPiggyBreak, valueForCategory } from "@/lib/categories";
import type { EntryFormValues } from "@/lib/entry-input";
import type { EntryDictionary } from "@/lib/entry-memory";
import { thrownMessage } from "@/lib/errors";
import { warsawToday } from "@/lib/today";

interface EntryEditor {
  /** Nowy wpis, opcjonalnie z wypełnionymi polami; podany typ jest już wybrany. */
  openNew: (prefill?: Partial<EntryFormValues>) => void;
  openEdit: (entry: Transaction) => void;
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
  | { kind: "edit"; entry: Transaction };

const blank = (today: string): EntryFormValues => ({
  amount: "",
  type: "wydatek",
  categoryValue: null,
  date: today,
  description: "",
});

function initialValues(target: Target, dictionary: EntryDictionary, today: string): EntryFormValues {
  if (target.kind === "new") return { ...blank(today), ...target.prefill };
  const { entry } = target;
  const category = categoryOf(entry, new Map(dictionary.categories.map((c) => [c.id, c])));
  return {
    amount: String(entry.amount).replace(".", ","),
    type: category?.type ?? "wydatek",
    categoryValue: category ? valueForCategory(category) : null,
    date: entry.date.slice(0, 10),
    description: entry.description ?? "",
  };
}

// Zerwane połączenie rzuca wyjątek zamiast zwrócić błąd.
async function attempt(action: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await action();
  } catch (thrown) {
    return { error: thrownMessage(thrown), message: "" };
  }
}

async function fetchDictionary(): Promise<EntryDictionary | null> {
  try {
    const response = await fetch("/wpisy/slownik");
    return response.ok ? ((await response.json()) as EntryDictionary) : null;
  } catch {
    return null;
  }
}

export function EntryProvider({ children }: { children: ReactNode }) {
  const [dictionary, setDictionary] = useState<EntryDictionary | null>(null);
  const [dictionaryFailed, setDictionaryFailed] = useState(false);
  // `key` wymusza świeży formularz i pustą paletę przy każdym otwarciu.
  const [form, setForm] = useState<{ key: number; open: boolean; target: Target }>({
    key: 0,
    open: false,
    target: { kind: "new", prefill: {} },
  });
  const [palette, setPalette] = useState({ key: 0, open: false });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const loadDictionary = useCallback(
    () =>
      fetchDictionary().then((loaded) => {
        setDictionaryFailed(loaded === null);
        if (loaded) setDictionary(loaded);
      }),
    []
  );
  useEffect(() => {
    void loadDictionary();
  }, [loadDictionary]);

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
    ({ error, message }: ActionResult) => {
      if (error) return error;
      closeForm();
      toast.success(message);
      void loadDictionary();
      return null;
    },
    [closeForm, loadDictionary]
  );

  const { target } = form;
  const entryId = target.kind === "edit" ? target.entry.id : null;

  const saveFromPalette = useCallback(
    async (values: EntryFormValues) => {
      closePalette();
      const error = finish(await attempt(() => saveEntryAction(null, values)));
      if (!error) return;
      // Nieudany zapis nie może zgubić wpisanego tekstu.
      toast.error("Nie zapisano wpisu", { description: error });
      openForm({ kind: "new", prefill: values });
    },
    [closePalette, finish, openForm]
  );
  const editFromPalette = useCallback(
    (values: EntryFormValues) => openForm({ kind: "new", prefill: values }),
    [openForm]
  );

  const editedCategory =
    target.kind === "edit" && dictionary
      ? dictionary.categories.find((c) => c.id === target.entry.category_id)
      : undefined;

  const remove = async () => finish(await attempt(() => deleteEntryAction(entryId)));

  return (
    <EntryContext.Provider value={editor}>
      {children}

      <GlassDialog
        open={form.open}
        onClose={closeForm}
        locked={busy}
        label={target.kind === "edit" ? "Edytuj wpis" : "Nowy wpis"}
        className="m-0 h-dvh w-screen sm:m-auto sm:h-fit sm:w-[min(540px,calc(100vw-32px))] sm:rounded-[30px]"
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
              editing={target.kind === "edit"}
              typeChosen={target.kind === "edit" || target.typeChosen === true}
              initial={initialValues(target, dictionary, today)}
              dictionary={dictionary}
              today={today}
              onClose={closeForm}
              onBusyChange={setBusy}
              onSubmit={async (values) =>
                finish(await attempt(() => saveEntryAction(entryId, values)))
              }
              onDelete={remove}
            />
          ) : (
            <div role="status" className="grid justify-items-center gap-4 px-6 py-16 text-center">
              <p className="text-[15px]">
                {dictionaryFailed ? "Nie udało się wczytać kategorii." : "Wczytywanie…"}
              </p>
              <div className="flex gap-2">
                {dictionaryFailed && (
                  <button type="button" onClick={() => void loadDictionary()} className={glassButton()}>
                    Spróbuj ponownie
                  </button>
                )}
                <button type="button" onClick={closeForm} className={glassButton({ tone: "quiet" })}>
                  Zamknij
                </button>
              </div>
            </div>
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
            dictionary={dictionary ?? { categories: [], memory: [] }}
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
