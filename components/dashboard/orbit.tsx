import type { CSSProperties } from "react";
import Link from "next/link";

import { RollingNumber } from "@/components/glass/rolling-number";
import { Tip } from "@/components/glass/tip";
import { FALLBACK_ICON, categoryLook, type CategoryLook } from "@/lib/category-style";
import type { CategoryTotal } from "@/lib/dashboard";
import { isOverLimit, limitUsage, type LimitStatus } from "@/lib/limits";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface Satellite {
  label: string;
  look: CategoryLook;
  /** Co jest w dymku pod nazwą, po jednej linii. */
  details: string[];
  href: string;
  /** Przekroczony limit: czerwone kółko. */
  alert: boolean;
}

/** Wydatki kategorii; kliknięcie otwiera jej wpisy. */
export const expenseSatellite = ({ category, total }: CategoryTotal, href: string): Satellite => ({
  label: category.name.trim(),
  look: categoryLook(category),
  details: [money(total)],
  href,
  alert: false,
});

/** Wykorzystanie limitu; kliknięcie otwiera limity. */
export function limitSatellite(status: LimitStatus): Satellite {
  const alert = isOverLimit(status);
  return {
    label: status.category.name.trim(),
    look: categoryLook(status.category),
    details: [limitUsage(status), ...(alert ? ["Limit przekroczony"] : [])],
    href: "/budzety",
    alert,
  };
}

export interface Ring {
  /** null, gdy nie ma czego liczyć. */
  percent: number | null;
  /** Czego dotyczy procent: „limitów”. */
  label: string;
  over: boolean;
}

/** Środek i promień toru, po którym stoją kategorie (kwadrat 262 px). */
const CENTER = 131;
const RADIUS = 109;
/** Pierwsza kategoria stoi u góry po prawej. */
const START_ANGLE = -1.1;

/** Pierścień wykorzystania z kategoriami dookoła. */
export function Orbit({
  ring: { percent, label: ringLabel, over },
  satellites,
  listLabel,
}: {
  ring: Ring;
  satellites: Satellite[];
  /** Czym są kategorie dookoła, dla czytnika ekranu. */
  listLabel: string;
}) {
  return (
    <div className="relative size-[262px] justify-self-center">
      <svg viewBox="0 0 180 180" aria-hidden className="absolute inset-[41px] size-[180px] -rotate-90 fill-none">
        <circle cx="90" cy="90" r="80" strokeWidth="11" className="stroke-white/17" />
        {percent !== null && percent > 0 && (
          <circle
            cx="90"
            cy="90"
            r="80"
            strokeWidth="11"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${Math.min(percent, 100)} 100`}
            className={over ? "arc stroke-[#ffb4a8]" : "arc stroke-white"}
          />
        )}
      </svg>

      <p className="absolute inset-0 grid place-content-center text-center text-sm text-white/80">
        <b className="text-[38px] leading-[1.1] font-semibold tracking-[-0.03em] text-white">
          {percent === null ? "—" : <RollingNumber value={String(percent)} />}
          {percent !== null && "%"}
        </b>
        {ringLabel}
      </p>

      <ul aria-label={listLabel}>
        {satellites.map(({ label, details, look: { icon: Icon, color }, href, alert }, i) => {
          const angle = (i / satellites.length) * 2 * Math.PI + START_ANGLE;
          return (
            <li
              key={label}
              className="absolute -m-[21px]"
              style={{
                left: Math.round(CENTER + RADIUS * Math.cos(angle)),
                top: Math.round(CENTER + RADIUS * Math.sin(angle)),
              }}
            >
              <Link
                href={href}
                aria-label={`${label}: ${details.join(", ")}`}
                className="hit-44 group/tip pop relative block rounded-full"
                style={{ "--i": i } as CSSProperties}
              >
                <span
                  className={cn(
                    "grid size-[42px] place-items-center rounded-full shadow-[0_10px_20px_-8px_rgb(0_0_0/0.6)] transition-transform duration-[400ms] ease-spring group-hover/tip:scale-[1.16]",
                    alert ? "bg-[#ffd9d3] text-danger" : "bg-white text-ink",
                    !alert && color && !color.ink && "text-white"
                  )}
                  // Przekroczony limit ma pierwszeństwo przed kolorem z Ustawień.
                  style={!alert && color ? { backgroundColor: color.hex } : undefined}
                >
                  {/* Własne kategorie bez wybranej ikony: kilka takich samych metek
                      obok siebie nic by nie mówiło. */}
                  {Icon === FALLBACK_ICON ? (
                    <span aria-hidden className="text-[17px] font-semibold uppercase">
                      {label.charAt(0)}
                    </span>
                  ) : (
                    <Icon aria-hidden className="size-[18px]" />
                  )}
                </span>
                <Tip className="@max-[600px]:hidden">{[label, ...details].join("\n")}</Tip>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
