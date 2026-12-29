"use client";

import {
  answerInviteAction,
  closeTransferAction,
  declineTransferAction,
  withdrawTransferAction,
} from "@/app/(app)/znajomi/actions";
import { Avatar } from "@/components/friends/avatar";
import { useFriendSheets } from "@/components/friends/friend-provider";
import { useDecision } from "@/components/friends/use-decision";
import { glassButton } from "@/components/glass/button";
import { taskHint, taskText, type Task } from "@/lib/notifications";
import { cn } from "@/lib/utils";

interface Choice {
  label: string;
  run: () => void;
}

/** Sprawa do decyzji: w powiadomieniach i w widoku Znajomi. */
export function TaskItem({
  task,
  today,
  className,
}: {
  task: Task;
  today: string;
  className?: string;
}) {
  const { openAccept, openPay } = useFriendSheets();
  const { busy, decide } = useDecision();

  function choices(): [Choice, Choice?] {
    if (task.kind === "invite") {
      const { id } = task.friend;
      return [
        { label: "Przyjmij", run: () => decide(() => answerInviteAction(id, true)) },
        { label: "Odrzuć", run: () => decide(() => answerInviteAction(id, false)) },
      ];
    }
    const { transfer } = task;
    const decline = {
      label: "Odrzuć",
      run: () => decide(() => declineTransferAction(transfer.id)),
    };
    const close = () => decide(() => closeTransferAction(transfer.id));
    switch (task.task) {
      case "accept":
        return [{ label: "Przyjmij", run: () => openAccept(transfer) }, decline];
      case "pay":
        return [{ label: "Oddaję", run: () => openPay(transfer) }, decline];
      case "declined":
        return [
          {
            label: "Usuń wpis",
            run: () => decide((answer) => withdrawTransferAction(transfer.id, answer)),
          },
          { label: "Zostaw wpis", run: close },
        ];
      case "refused":
        return [{ label: "W porządku", run: close }];
    }
  }
  const [main, other] = choices();
  const name = task.kind === "invite" ? task.friend.name : task.transfer.friend;

  return (
    <li className={cn("grid gap-3 rounded-2xl p-3.5", className)}>
      <div className="flex items-center gap-3">
        <Avatar name={name} />
        <div className="min-w-0 flex-1 wrap-break-word">
          <p className="leading-snug font-medium">{taskText(task)}</p>
          <p className="text-[13px] text-ink-soft">{taskHint(task, today)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={main.run} className={glassButton()}>
          {main.label}
        </button>
        {other && (
          <button
            type="button"
            disabled={busy}
            onClick={other.run}
            className={glassButton({ tone: "quiet" })}
          >
            {other.label}
          </button>
        )}
      </div>
    </li>
  );
}
