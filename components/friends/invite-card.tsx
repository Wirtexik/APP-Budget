"use client";

import { useState, useTransition, type CSSProperties, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";

import { inviteFriendAction, removeFriendAction } from "@/app/(app)/znajomi/actions";
import { MyCode } from "@/components/friends/my-code";
import { useDecision } from "@/components/friends/use-decision";
import { glassButton } from "@/components/glass/button";
import { Field } from "@/components/glass/field";
import { Glow } from "@/components/glass/glow";
import { SPAN, TOUCH_WRAP } from "@/components/glass/grid";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { ROW, ROW_ITEM } from "@/components/transactions/row-style";
import { attempt } from "@/lib/action-result";
import { cleanCode, formatCode, type Friend, type FriendProfile } from "@/lib/friends";
import { cn } from "@/lib/utils";

function Invited({ friend }: { friend: Friend }) {
  const { busy, decide } = useDecision();
  return (
    <li className={ROW_ITEM}>
      <div className={ROW}>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-medium", TOUCH_WRAP)}>{friend.name}</span>
          <span className="block text-[13px] text-ink-soft">czeka na przyjęcie</span>
        </span>
        <button
          type="button"
          disabled={busy}
          aria-label={`Cofnij zaproszenie: ${friend.name}`}
          onClick={() => decide(() => removeFriendAction(friend.id))}
          className={glassButton({ tone: "quiet" })}
        >
          Cofnij
        </button>
      </div>
    </li>
  );
}

/** Zaproszenie kodem znajomego, te, które czekają na odpowiedź, i mój własny kod. */
export function InviteCard({
  index,
  invited,
  profile,
}: {
  index: number;
  invited: Friend[];
  profile: FriendProfile | null;
}) {
  const { reload } = useNotifications();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      const result = await attempt(() => inviteFriendAction(code));
      setError(result.error);
      if (result.error !== null) return;
      setCode("");
      toast.success(result.message);
      await reload();
    });
  }

  return (
    <section
      className={cn(SPAN.side, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Zaproś znajomego</h2>
      <form onSubmit={submit} className="mt-3.5 grid gap-3">
        <Field
          label="Kod znajomego"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="np. K7QF-2MXD"
          value={formatCode(code)}
          // Zablokowane pole gubi fokus, a pomyłkę poprawia się od razu.
          readOnly={busy}
          onChange={(e) => {
            setError(null);
            setCode(cleanCode(e.target.value));
          }}
        />
        {error && (
          <p role="alert" className="drop text-[15px] font-medium text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={cn(glassButton(), "h-[50px] rounded-2xl")}>
          <UserPlus aria-hidden />
          {busy ? "Wysyłanie…" : "Zaproś"}
        </button>
      </form>
      {invited.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-2">
          {invited.map((friend) => (
            <Invited key={friend.id} friend={friend} />
          ))}
        </ul>
      )}
      <hr className="my-4 border-ink-line" />
      <MyCode profile={profile} />
    </section>
  );
}
