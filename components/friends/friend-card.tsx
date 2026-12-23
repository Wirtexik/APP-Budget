"use client";

import { useState, type CSSProperties } from "react";
import { HandCoins, Send, UserMinus } from "lucide-react";

import { removeFriendAction } from "@/app/(app)/znajomi/actions";
import { Avatar } from "@/components/friends/avatar";
import { useFriendSheets } from "@/components/friends/friend-provider";
import { useDecision } from "@/components/friends/use-decision";
import { glassButton } from "@/components/glass/button";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import type { Friend } from "@/lib/friends";
import { cn } from "@/lib/utils";

/** Znajomy z dwoma skrótami; usunięcie prosi o potwierdzenie w tym samym miejscu. */
export function FriendCard({ index, friend }: { index: number; friend: Friend }) {
  const { openRequest, openSend } = useFriendSheets();
  const { busy, decide } = useDecision();
  const [confirming, setConfirming] = useState(false);

  return (
    <section
      aria-label={friend.name}
      className={cn(SPAN.third, "rise glow-card glass-card grid content-between gap-4 rounded-[26px] p-5")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <div className="flex items-center gap-3">
        <Avatar name={friend.name} />
        <h2 title={friend.name} className="min-w-0 flex-1 truncate font-medium">
          {friend.name}
        </h2>
        {!confirming && (
          <button
            type="button"
            aria-label={`Usuń znajomego: ${friend.name}`}
            title="Usuń znajomego"
            onClick={() => setConfirming(true)}
            className="-m-2 grid size-10 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-white/60 hover:text-ink"
          >
            <UserMinus aria-hidden className="size-[18px]" />
          </button>
        )}
      </div>
      {confirming ? (
        <div className="drop grid gap-3">
          <p className="text-[13px] text-ink-soft">
            Przyjęte przelewy zostaną u was obojga. Nieprzyjęte wrócą do nadawców, a prośby znikną.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => decide(() => removeFriendAction(friend.id))}
              className={glassButton({ tone: "danger" })}
            >
              Usuń
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className={glassButton({ tone: "quiet" })}
            >
              Zostaw
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openSend(friend.id)}
            className={cn(glassButton({ tone: "light" }), "px-3.5")}
          >
            <Send aria-hidden />
            Przelew
          </button>
          <button
            type="button"
            onClick={() => openRequest({ friendId: friend.id })}
            className={cn(glassButton({ tone: "light" }), "px-3.5")}
          >
            <HandCoins aria-hidden />
            Poproś o zwrot
          </button>
        </div>
      )}
    </section>
  );
}
