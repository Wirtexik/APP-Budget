"use client";

// Pytanie „kiedy to było?”. Zadaje je zapis, od którego zależy saldo, a aplikacja nie
// może sama wiedzieć, jak jest (lib/balance-question.ts). Pyta o to, co człowiek pamięta:
// przed konkretną godziną czy po niej. Stoi w powłoce, więc działa tak samo
// w formularzu, w Ctrl K i przy przyjmowaniu przelewu.

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

import { glassButton } from "@/components/glass/button";
import { GlassDialog } from "@/components/glass/dialog";
import { attempt, type ActionResult } from "@/lib/action-result";
import type { BalanceAnswer, BalanceChoice, BalanceQuestion } from "@/lib/balance-question";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

type Kind = BalanceQuestion["kind"];

const TITLE: Record<Kind, string> = {
  entry: "Kiedy to było?",
  arrival: "Czy te pieniądze były już na koncie?",
};

function answers(kind: Kind, hour: string | null) {
  if (kind === "arrival") return { kept: "Tak, były już wtedy", changed: "Nie, doszły później" };
  return hour
    ? { kept: `Przed ${hour}`, changed: `Po ${hour}` }
    : { kept: "Przed ustawieniem salda", changed: "Po ustawieniu salda" };
}

interface AskOptions {
  /** Przycisk zamykający bez odpowiedzi. */
  cancelLabel?: string;
}

type Ask = (question: BalanceQuestion, options?: AskOptions) => Promise<BalanceAnswer | null>;

const AskContext = createContext<Ask | null>(null);

/** Zadaje pytanie; null, gdy użytkownik zamknął okno bez odpowiedzi. */
export function useAskBalance(): Ask {
  const ask = useContext(AskContext);
  if (!ask) throw new Error("useAskBalance działa tylko wewnątrz <BalanceQuestionProvider>.");
  return ask;
}

export interface AnsweredResult {
  result: ActionResult;
  /** Do powtórzenia zapisu bez zadawania pytania drugi raz. */
  answer: BalanceAnswer | null;
}

/**
 * Zapis, który może zależeć od odpowiedzi: pyta i ponawia go z odpowiedzią. null,
 * gdy użytkownik wrócił bez niej; nic się wtedy nie zapisało.
 */
export function useAnsweredSave() {
  const ask = useAskBalance();
  return useCallback(
    async (
      action: (answer: BalanceAnswer | null) => Promise<ActionResult>,
      known: BalanceAnswer | null = null
    ): Promise<AnsweredResult | null> => {
      let answer = known;
      for (;;) {
        const current = answer;
        const result = await attempt(() => action(current));
        if (!result.question) return { result, answer };
        const given = await ask(result.question);
        if (!given) return null;
        answer = { ...answer, ...given };
      }
    },
    [ask]
  );
}

function Choice({
  choice,
  kind,
  picked,
  onPick,
}: {
  choice: BalanceChoice;
  kind: Kind;
  picked: "kept" | "changed" | undefined;
  onPick: (value: "kept" | "changed") => void;
}) {
  const label = answers(kind, choice.hour);
  return (
    <section className="grid gap-2.5">
      <p className="text-[15px]">
        Saldo konta <strong className="font-semibold">{choice.account}</strong> ustawiono{" "}
        {choice.since}.
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        {(["kept", "changed"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={picked === value}
            onClick={() => onPick(value)}
            className={cn(
              "grid cursor-pointer content-between gap-3 rounded-2xl p-4 text-left transition-colors",
              picked === value
                ? "bg-ink text-white"
                : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
            )}
          >
            <span className="leading-snug font-medium">{label[value]}</span>
            <span className={cn("text-[13px]", picked === value ? "text-white/80" : "text-ink-soft")}>
              Saldo:{" "}
              <span className="text-[17px] font-semibold whitespace-nowrap tabular-nums">
                {money(choice[value])}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function QuestionSheet({
  question,
  cancelLabel,
  onAnswer,
  onClose,
}: {
  question: BalanceQuestion;
  cancelLabel: string;
  onAnswer: (answer: BalanceAnswer) => void;
  onClose: () => void;
}) {
  const [answer, setAnswer] = useState<BalanceAnswer>({});

  // Przy jednym koncie wystarczy kliknięcie; transfer może pytać o oba.
  function pick(id: string, value: "kept" | "changed") {
    const next = { ...answer, [id]: value };
    setAnswer(next);
    if (question.choices.every(({ accountId }) => next[accountId])) onAnswer(next);
  }

  return (
    <div className="grid gap-5 p-6 sm:p-7">
      <header className="grid gap-1">
        {/* Fokus na tytule: Enter wciśnięty z rozpędu nie może wybrać odpowiedzi. */}
        <h2 data-autofocus data-bare tabIndex={-1} className="text-xl font-semibold tracking-[-0.02em]">
          {TITLE[question.kind]}
        </h2>
        <p className="text-[15px] font-medium">{question.subject}</p>
        <p className="text-[15px] text-ink-soft">Od tego zależy, czy zmieni się saldo.</p>
      </header>
      {question.choices.map((choice) => (
        <Choice
          key={choice.accountId}
          choice={choice}
          kind={question.kind}
          picked={answer[choice.accountId]}
          onPick={(value) => pick(choice.accountId, value)}
        />
      ))}
      <button
        type="button"
        onClick={onClose}
        className={glassButton({ tone: "quiet", className: "justify-self-end" })}
      >
        {cancelLabel}
      </button>
    </div>
  );
}

export function BalanceQuestionProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{
    key: number;
    open: boolean;
    question: BalanceQuestion | null;
    cancelLabel: string;
  }>({ key: 0, open: false, question: null, cancelLabel: "" });
  const resolve = useRef<((answer: BalanceAnswer | null) => void) | null>(null);

  const finish = useCallback((answer: BalanceAnswer | null) => {
    resolve.current?.(answer);
    resolve.current = null;
    setShown((s) => ({ ...s, open: false }));
  }, []);

  const ask = useCallback<Ask>(
    (question, { cancelLabel = "Wróć" } = {}) =>
      new Promise((done) => {
        // Nowe pytanie zastępuje poprzednie, które zostaje bez odpowiedzi.
        resolve.current?.(null);
        resolve.current = done;
        setShown((s) => ({ key: s.key + 1, open: true, question, cancelLabel }));
      }),
    []
  );

  return (
    <AskContext.Provider value={ask}>
      {children}
      <GlassDialog
        open={shown.open}
        onClose={() => finish(null)}
        label={shown.question ? TITLE[shown.question.kind] : "Pytanie o saldo"}
        className="m-auto h-fit w-[min(500px,calc(100vw-24px))] rounded-[30px]"
      >
        {shown.question && (
          <QuestionSheet
            key={shown.key}
            question={shown.question}
            cancelLabel={shown.cancelLabel}
            onAnswer={finish}
            onClose={() => finish(null)}
          />
        )}
      </GlassDialog>
    </AskContext.Provider>
  );
}
