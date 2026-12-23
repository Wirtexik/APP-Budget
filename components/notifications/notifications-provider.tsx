"use client";

// Powiadomienia i lista znajomych, dostępne z każdego widoku. Pobierane po otwarciu
// aplikacji, po każdym zapisie, na sygnał z bazy i po powrocie do karty.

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

import { markSeenAction } from "@/app/(app)/powiadomienia/actions";
import { useLiveSignal } from "@/components/notifications/use-live-signal";
import type { Id } from "@/lib/budget";
import type { UserNotice } from "@/lib/notices";
import { taskHint, taskText, tasksOf, type Inbox, type Task } from "@/lib/notifications";
import { warsawToday } from "@/lib/today";

interface NotificationsState {
  /** null, dopóki się nie wczytają. */
  inbox: Inbox | null;
  failed: boolean;
  /** Sprawy, które czekają na moją decyzję. */
  tasks: Task[];
  /** Limity, jutrzejsze płatności i postęp celów, także przeczytane. */
  notices: UserNotice[];
  /** Wszystkie widoczne powiadomienia są już przeczytane, na każdym urządzeniu. */
  markRead: () => void;
  reload: () => Promise<void>;
}

interface Loaded extends Inbox {
  notices: UserNotice[];
}

const NotificationsContext = createContext<NotificationsState | null>(null);

export function useNotifications(): NotificationsState {
  const state = useContext(NotificationsContext);
  if (!state) throw new Error("useNotifications działa tylko wewnątrz <NotificationsProvider>.");
  return state;
}

async function fetchAll(): Promise<Loaded | null> {
  try {
    const response = await fetch("/powiadomienia");
    return response.ok ? ((await response.json()) as Loaded) : null;
  } catch {
    return null;
  }
}

export function NotificationsProvider({ userId, children }: { userId: Id; children: ReactNode }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const known = useRef<Set<string> | null>(null);

  // Sprawy, które przyszły przy otwartej aplikacji, pokazują się od razu. Tych sprzed
  // otwarcia pilnuje liczba przy dzwonku. O wpłacie na cel i o zaplanowanej płatności
  // mówi już komunikat po ich zapisaniu, więc tu zostaje tylko limit.
  const announce = useCallback((tasks: Task[], notices: UserNotice[]) => {
    const before = known.current;
    known.current = new Set([...tasks, ...notices].map(({ key }) => key));
    if (!before) return;
    for (const task of tasks) {
      if (before.has(task.key)) continue;
      toast(taskText(task), { description: taskHint(task, warsawToday()) });
    }
    for (const { key, kind, title, text, unread } of notices) {
      if (kind === "limit" && unread && !before.has(key)) toast(title, { description: text });
    }
  }, []);

  const reload = useCallback(() => {
    const request = ++latest.current;
    return fetchAll().then((fresh) => {
      // Spóźniona odpowiedź nie może przykryć nowszej.
      if (request !== latest.current) return;
      setFailed(fresh === null);
      if (!fresh) return;
      setLoaded(fresh);
      announce(tasksOf(fresh), fresh.notices);
    });
  }, [announce]);

  const markRead = useCallback(() => {
    const unread = loaded?.notices.filter((notice) => notice.unread) ?? [];
    if (unread.length === 0) return;
    setLoaded((l) => l && { ...l, notices: l.notices.map((n) => ({ ...n, unread: false })) });
    // Bez sieci licznik po prostu wróci przy następnym otwarciu.
    void markSeenAction(unread.map(({ key }) => key)).catch(() => undefined);
  }, [loaded]);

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

  const state = useMemo<NotificationsState>(
    () => ({
      inbox: loaded,
      failed,
      tasks: loaded ? tasksOf(loaded) : [],
      notices: loaded?.notices ?? [],
      markRead,
      reload,
    }),
    [loaded, failed, markRead, reload]
  );
  return <NotificationsContext.Provider value={state}>{children}</NotificationsContext.Provider>;
}
