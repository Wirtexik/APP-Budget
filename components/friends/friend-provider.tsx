"use client";

// Okna przelewów ze znajomymi. Stoją w powłoce, bo otwierają je i widok Znajomi,
// i powiadomienia, i wpis („Poproś o zwrot”); robi się to przez `useFriendSheets()`.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { AcceptSheet } from "@/components/friends/accept-sheet";
import { PaySheet } from "@/components/friends/pay-sheet";
import { RefundSheet } from "@/components/friends/refund-sheet";
import { RequestSheet } from "@/components/friends/request-sheet";
import { SendSheet } from "@/components/friends/send-sheet";
import { DictionaryStatus, useDictionary } from "@/components/entry/dictionary-provider";
import { GlassDialog } from "@/components/glass/dialog";
import { FORM_SHEET } from "@/components/glass/sheet-form";
import { useNotifications } from "@/components/notifications/notifications-provider";
import type { Id } from "@/lib/budget";
import type { EntryDictionary } from "@/lib/entry-memory";
import type { FriendTransfer } from "@/lib/friend-transfers";
import type { RequestFormValues } from "@/lib/friend-input";
import { friendsOnly } from "@/lib/friends";
import type { RefundDetails } from "@/lib/refunds";
import { warsawToday } from "@/lib/today";

type Target =
  | { kind: "send"; friendId: Id | null }
  | { kind: "request"; values: Partial<RequestFormValues> }
  | { kind: "pay" | "accept"; transfer: FriendTransfer }
  | { kind: "refund"; refund: RefundDetails };

interface FriendSheets {
  openSend: (friendId?: Id) => void;
  openRequest: (values?: Partial<RequestFormValues>) => void;
  openPay: (transfer: FriendTransfer) => void;
  openAccept: (transfer: FriendTransfer) => void;
  openRefund: (refund: RefundDetails) => void;
}

const FriendContext = createContext<FriendSheets | null>(null);

export function useFriendSheets(): FriendSheets {
  const sheets = useContext(FriendContext);
  if (!sheets) throw new Error("useFriendSheets działa tylko wewnątrz <FriendProvider>.");
  return sheets;
}

const LABELS: Record<Target["kind"], string> = {
  send: "Przelew do znajomego",
  request: "Poproś o zwrot",
  pay: "Oddaj znajomemu",
  accept: "Przyjmij przelew",
  refund: "Zwrot",
};

export function FriendProvider({ children }: { children: ReactNode }) {
  const { dictionary } = useDictionary();
  const { inbox, reload } = useNotifications();
  // `key` wymusza świeży formularz przy każdym otwarciu.
  const [sheet, setSheet] = useState<{ key: number; open: boolean; target: Target | null }>({
    key: 0,
    open: false,
    target: null,
  });
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback((target: Target) => {
    setToday(warsawToday());
    setSheet((s) => ({ key: s.key + 1, open: true, target }));
  }, []);
  const close = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);
  const done = useCallback(() => {
    close();
    void reload();
  }, [close, reload]);

  const sheets = useMemo<FriendSheets>(
    () => ({
      openSend: (friendId) => open({ kind: "send", friendId: friendId ?? null }),
      openRequest: (values = {}) => open({ kind: "request", values }),
      openPay: (transfer) => open({ kind: "pay", transfer }),
      openAccept: (transfer) => open({ kind: "accept", transfer }),
      openRefund: (refund) => open({ kind: "refund", refund }),
    }),
    [open]
  );

  const friends = friendsOnly(inbox?.friends ?? []);
  // Jedynego znajomego nie trzeba wybierać.
  const only = friends.length === 1 ? friends[0].id : null;

  function content(target: Target, known: EntryDictionary) {
    const common = { today, onDone: done, onClose: close, onBusyChange: setBusy };
    switch (target.kind) {
      case "send":
        return (
          <SendSheet
            friendId={target.friendId ?? only}
            friends={friends}
            dictionary={known}
            {...common}
          />
        );
      case "request":
        return (
          <RequestSheet
            initial={{ friendId: only, amount: "", title: "", expenseDate: null, ...target.values }}
            friends={friends}
            {...common}
          />
        );
      case "pay":
        return <PaySheet transfer={target.transfer} dictionary={known} {...common} />;
      case "accept":
        return <AcceptSheet transfer={target.transfer} accounts={known.accounts} {...common} />;
      case "refund":
        return <RefundSheet refund={target.refund} accounts={known.accounts} {...common} />;
    }
  }

  return (
    <FriendContext.Provider value={sheets}>
      {children}
      <GlassDialog
        open={sheet.open}
        onClose={close}
        locked={busy}
        label={sheet.target ? LABELS[sheet.target.kind] : "Znajomi"}
        className={FORM_SHEET}
      >
        {sheet.target &&
          (dictionary ? (
            <div key={sheet.key} className="contents">
              {content(sheet.target, dictionary)}
            </div>
          ) : (
            <DictionaryStatus onClose={close} />
          ))}
      </GlassDialog>
    </FriendContext.Provider>
  );
}
