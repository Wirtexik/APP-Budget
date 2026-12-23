"use client";

// Kategorie, konta i pamięć opisów dla okien i Ctrl K. Pobierane po otwarciu
// aplikacji i po każdym zapisie, więc okno otwiera się bez czekania.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { glassButton } from "@/components/glass/button";
import type { EntryDictionary } from "@/lib/entry-memory";

interface DictionaryState {
  /** null, dopóki się nie wczyta. */
  dictionary: EntryDictionary | null;
  failed: boolean;
  reload: () => Promise<void>;
}

const DictionaryContext = createContext<DictionaryState | null>(null);

export function useDictionary(): DictionaryState {
  const state = useContext(DictionaryContext);
  if (!state) throw new Error("useDictionary działa tylko wewnątrz <DictionaryProvider>.");
  return state;
}

async function fetchDictionary(): Promise<EntryDictionary | null> {
  try {
    const response = await fetch("/wpisy/slownik");
    return response.ok ? ((await response.json()) as EntryDictionary) : null;
  } catch {
    return null;
  }
}

export function DictionaryProvider({ children }: { children: ReactNode }) {
  const [dictionary, setDictionary] = useState<EntryDictionary | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(
    () =>
      fetchDictionary().then((loaded) => {
        setFailed(loaded === null);
        if (loaded) setDictionary(loaded);
      }),
    []
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const state = useMemo(() => ({ dictionary, failed, reload }), [dictionary, failed, reload]);
  return <DictionaryContext.Provider value={state}>{children}</DictionaryContext.Provider>;
}

/** Treść okna, dopóki nie ma kategorii i kont. */
export function DictionaryStatus({ onClose }: { onClose: () => void }) {
  const { failed, reload } = useDictionary();
  return (
    <div role="status" className="grid justify-items-center gap-4 px-6 py-16 text-center">
      <p className="text-[15px]">
        {failed ? "Nie udało się wczytać kategorii i kont." : "Wczytywanie…"}
      </p>
      <div className="flex gap-2">
        {failed && (
          <button type="button" onClick={() => void reload()} className={glassButton()}>
            Spróbuj ponownie
          </button>
        )}
        <button type="button" onClick={onClose} className={glassButton({ tone: "quiet" })}>
          Zamknij
        </button>
      </div>
    </div>
  );
}
