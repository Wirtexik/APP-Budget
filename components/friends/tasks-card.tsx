import type { CSSProperties } from "react";

import { TaskItem } from "@/components/friends/task-item";
import { WaitingItem } from "@/components/friends/waiting-item";
import { Glow } from "@/components/glass/glow";
import { SPAN } from "@/components/glass/grid";
import { tasksOf, waitingOf, type Inbox } from "@/lib/notifications";
import { cn } from "@/lib/utils";

/** Sprawy do decyzji, a pod nimi to, na co czekam. */
export function TasksCard({
  index,
  inbox,
  today,
  alone,
}: {
  index: number;
  inbox: Inbox;
  today: string;
  /** Nie ma jeszcze ani jednego znajomego. */
  alone: boolean;
}) {
  const tasks = tasksOf(inbox);
  const waiting = waitingOf(inbox);
  return (
    <section
      className={cn(SPAN.wide, "rise glow-card glass-card rounded-[26px] p-5 @max-[600px]:p-4")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <h2 className="text-lg font-semibold tracking-[-0.01em]">Do załatwienia</h2>
      {tasks.length > 0 && (
        <ul className="mt-3.5 grid grid-cols-1 gap-2">
          {tasks.map((task) => (
            <TaskItem key={task.key} task={task} today={today} className="bg-white/50" />
          ))}
        </ul>
      )}
      {waiting.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 px-1 text-sm font-medium text-ink-soft">
            Czekasz na odpowiedź
          </h3>
          <ul className="grid grid-cols-1 gap-2">
            {waiting.map((transfer) => (
              <WaitingItem key={transfer.id} transfer={transfer} today={today} />
            ))}
          </ul>
        </>
      )}
      {tasks.length === 0 && waiting.length === 0 && (
        <p className="mt-2 max-w-xl text-[15px] text-ink-soft">
          {alone
            ? "Zaproś kogoś, kto też ma Budżet: wpisz jego kod albo podaj mu swój. Przelew wpiszesz raz, a pojawi się u was obojga. Zwrot obniży wydatek, zamiast udawać przychód."
            : "Nic nie czeka na decyzję."}
        </p>
      )}
    </section>
  );
}
