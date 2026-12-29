"use client";

import { HandCoins, Send } from "lucide-react";

import { useFriendSheets } from "@/components/friends/friend-provider";
import { glassButton } from "@/components/glass/button";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { PHONE_ACTION } from "@/components/shell/phone-action";
import { friendsOnly } from "@/lib/friends";
import { cn } from "@/lib/utils";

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
        className={cn(glassButton({ tone: "light" }), PHONE_ACTION)}
      >
        <HandCoins aria-hidden />
        Poproś o zwrot
      </button>
      <button
        type="button"
        onClick={() => openSend()}
        className={cn(glassButton(), PHONE_ACTION)}
      >
        <Send aria-hidden />
        Nowy przelew
      </button>
    </>
  );
}
