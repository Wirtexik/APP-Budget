"use client";

import { HandCoins, Send } from "lucide-react";

import { useFriendSheets } from "@/components/friends/friend-provider";
import { glassButton } from "@/components/glass/button";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { friendsOnly } from "@/lib/friends";

/** Przyciski w nagłówku; bez znajomych nie ma do kogo wysłać. */
export function FriendActions() {
  const { openRequest, openSend } = useFriendSheets();
  const { inbox } = useNotifications();
  if (friendsOnly(inbox?.friends ?? []).length === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => openRequest()}
        className={glassButton({ tone: "light" })}
      >
        <HandCoins aria-hidden />
        Poproś o zwrot
      </button>
      <button type="button" onClick={() => openSend()} className={glassButton()}>
        <Send aria-hidden />
        Nowy przelew
      </button>
    </>
  );
}
