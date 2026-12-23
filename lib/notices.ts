// Powiadomienia, które tylko informują (czysta logika): przekroczony limit, jutrzejsza
// płatność i postęp celu. Wynikają ze stanu, więc znikają same, gdy przestają być aktualne.
// Klucz opisuje stan: nowy stan to nowy klucz, a przeczytane pamięta tabela `seen_notices`.
// Sprawy do decyzji: lib/notifications.ts.

import { shiftDay } from "@/lib/budget";
import type { Payment } from "@/lib/dashboard";
import {
  goalAmounts,
  goalPercent,
  goalStatus,
  openGoals,
  savedOn,
  type GoalChange,
  type SavedGoal,
} from "@/lib/goals";
import { isOverLimit, limitUsage, type LimitStatus } from "@/lib/limits";
import { shortMoney } from "@/lib/money";

export type NoticeKind = "limit" | "payment" | "goal";

export interface Notice {
  key: string;
  kind: NoticeKind;
  title: string;
  text: string;
  href: string;
}

export interface UserNotice extends Notice {
  unread: boolean;
}

/** Cel daje znać po przejściu każdego z tych progów, od najwyższego. */
const MILESTONES = [100, 75, 50, 25];
/** Tyle dni postęp celu jest jeszcze nowiną. */
const FRESH_DAYS = 7;

function limitNotice(status: LimitStatus, today: string): Notice[] {
  if (!isOverLimit(status)) return [];
  const { category, limit, used } = status;
  return [
    {
      // Z kwotą limitu: podniesiony i znów przekroczony to nowa sprawa.
      key: `limit:${category.id}:${today.slice(0, 7)}:${limit}`,
      kind: "limit",
      title: `Limit ${category.name.trim()} przekroczony`,
      text: `O ${shortMoney(used - limit)}. Wydane ${limitUsage(status)}.`,
      href: "/budzety",
    },
  ];
}

function paymentNotice({ key, date, title, category, amount }: Payment, today: string): Notice[] {
  if (amount >= 0 || date !== shiftDay(today, 1)) return [];
  const name = category.name.trim();
  return [
    {
      key: `payment:${key}:${date}`,
      kind: "payment",
      title: `Jutro: ${title}`,
      text: title === name ? shortMoney(-amount) : `${shortMoney(-amount)} · ${name}`,
      href: "/pulpit",
    },
  ];
}

function goalNotice(goal: SavedGoal, changes: GoalChange[], today: string): Notice[] {
  const before = { ...goal, saved: savedOn(goal, changes, shiftDay(today, -FRESH_DAYS)) };
  const [now, earlier] = [goalPercent(goal), goalPercent(before)];
  if (now === null || earlier === null) return [];
  const passed = MILESTONES.find((step) => now >= step && earlier < step);
  if (passed === undefined) return [];
  const status = goalStatus(goal) ?? "";
  return [
    {
      key: `goal:${goal.id}:${passed}`,
      kind: "goal",
      title: now >= 100 ? `Cel „${goal.name}” osiągnięty` : `Cel „${goal.name}” ma już ${now}%`,
      text:
        now >= 100
          ? `Masz ${goalAmounts(goal)}.`
          : `${goalAmounts(goal)}, ${status}.`,
      href: "/budzety",
    },
  ];
}

export const noticesOf = ({
  limits,
  payments,
  goals,
  changes,
  today,
}: {
  limits: LimitStatus[];
  payments: Payment[];
  goals: SavedGoal[];
  changes: GoalChange[];
  today: string;
}): Notice[] => [
  ...limits.flatMap((status) => limitNotice(status, today)),
  ...payments.flatMap((payment) => paymentNotice(payment, today)),
  ...openGoals(goals).flatMap((goal) => goalNotice(goal, changes, today)),
];
