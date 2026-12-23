"use client";

// Powiadomienia i lista znajomych, dostępne z każdego widoku. Pobierane po otwarciu
// aplikacji, po własnych decyzjach, na sygnał z bazy i po powrocie do karty.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useLiveSignal } from "@/components/notifications/use-live-signal";
import type { Id } from "@/lib/budget";
import { taskHint, taskText, tasksOf, type Inbox, type Task } from "@/lib/notifications";
import { warsawToday } from "@/lib/today";

interface NotificationsState {
  /** null, dopóki się nie wczytają. */
  inbox: Inbox | null;
  failed: boolean;
  /** Sprawy, które czekają na moją decyzję. */
  tasks: Task[];
  reload: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsState | null>(null);

export function useNotifications(): NotificationsState {
  const state = useContext(NotificationsContext);
  if (!state) throw new Error("useNotifications działa tylko wewnątrz <NotificationsProvider>.");
  return state;
}

async function fetchInbox(): Promise<Inbox | null> {
  try {
    const response = await fetch("/powiadomienia");
    return response.ok ? ((await response.json()) as Inbox) : null;
  } catch {
    return null;
  }
}

export function NotificationsProvider({ userId, children }: { userId: Id; children: ReactNode }) {
  const router = useRouter();
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const known = useRef<Set<string> | null>(null);

  // Sprawy, które przyszły przy otwartej aplikacji, pokazują się od razu. Tych sprzed
  // otwarcia pilnuje liczba przy dzwonku.
  const announce = useCallback((tasks: Task[]) => {
    const before = known.current;
    known.current = new Set(tasks.map(({ key }) => key));
    if (!before) return;
    for (const task of tasks) {
      if (before.has(task.key)) continue;
      toast(taskText(task), { description: taskHint(task, warsawToday()) });
    }
  }, []);

  const reload = useCallback(() => {
    const request = ++latest.current;
    return fetchInbox().then((loaded) => {
      // Spóźniona odpowiedź nie może przykryć nowszej.
      if (request !== latest.current) return;
      setFailed(loaded === null);
      if (!loaded) return;
      setInbox(loaded);
      announce(tasksOf(loaded));
    });
  }, [announce]);

  useEffect(() => {
    void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  // Widok też może pokazywać stan przelewu, np. „czeka na przyjęcie” w Transakcjach.
  const onSignal = useCallback(() => {
    void reload();
    router.refresh();
  }, [reload, router]);
  useLiveSignal(userId, onSignal);

  const state = useMemo(
    () => ({ inbox, failed, tasks: inbox ? tasksOf(inbox) : [], reload }),
    [inbox, failed, reload]
  );
  return <NotificationsContext.Provider value={state}>{children}</NotificationsContext.Provider>;
}
