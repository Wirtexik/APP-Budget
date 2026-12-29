import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface Step {
  /** Dla czytnika ekranu: „Poprzedni miesiąc”. */
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

function StepButton({ label, disabled, onClick, icon: Icon }: Step & { icon: LucideIcon }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="hit-44 grid size-9 cursor-pointer place-items-center rounded-full transition-colors hover:bg-white/60 disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}

/** ‹ Grudzień 2026 › */
export function Stepper({
  label,
  value,
  previous,
  next,
  className,
}: {
  label: string;
  value: string;
  previous: Step;
  next: Step;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex h-11 items-center justify-between rounded-full bg-white/50 p-1", className)}
    >
      <StepButton {...previous} icon={ChevronLeft} />
      <span aria-live="polite" className="min-w-[130px] px-1 text-center text-sm font-semibold">
        {value}
      </span>
      <StepButton {...next} icon={ChevronRight} />
    </div>
  );
}
