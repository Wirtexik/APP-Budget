import type { CSSProperties } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { RollingNumber } from "@/components/glass/rolling-number";
import { Tip } from "@/components/glass/tip";
import { FALLBACK_ICON } from "@/lib/category-style";
import { money } from "@/lib/money";

export interface Satellite {
  label: string;
  /** W groszach. */
  total: number;
  icon: LucideIcon;
  /** Wpisy tej kategorii z bieżącego miesiąca. */
  href: string;
}

/** Środek i promień toru, po którym stoją kategorie (kwadrat 262 px). */
const CENTER = 131;
const RADIUS = 109;
/** Pierwsza kategoria stoi u góry po prawej. */
const START_ANGLE = -1.1;

// Pierścień z największymi kategoriami dookoła. Do etapu 5 pokazuje, jaką część
// przychodów już wydano; z limitami pokaże ich wykorzystanie.
export function Orbit({
  percent,
  satellites,
}: {
  /** null, gdy w tym miesiącu nie ma przychodów. */
  percent: number | null;
  satellites: Satellite[];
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
            className={percent > 100 ? "arc stroke-[#ffb4a8]" : "arc stroke-white"}
          />
        )}
      </svg>

      <p className="absolute inset-0 grid place-content-center text-center text-sm text-white/80">
        <b className="text-[38px] leading-[1.1] font-semibold tracking-[-0.03em] text-white">
          {percent === null ? "—" : <RollingNumber value={String(percent)} />}
          {percent !== null && "%"}
        </b>
        {percent === null ? "bez przychodów" : "przychodów"}
      </p>

      <ul aria-label="Największe wydatki miesiąca">
        {satellites.map(({ label, total, icon: Icon, href }, i) => {
          const angle = (i / satellites.length) * 2 * Math.PI + START_ANGLE;
          return (
            <li
              key={href}
              className="absolute -m-[21px]"
              style={{
                left: Math.round(CENTER + RADIUS * Math.cos(angle)),
                top: Math.round(CENTER + RADIUS * Math.sin(angle)),
              }}
            >
              <Link
                href={href}
                aria-label={`${label}: ${money(total)}`}
                className="group/tip pop relative block rounded-full"
                style={{ "--i": i } as CSSProperties}
              >
                <span className="grid size-[42px] place-items-center rounded-full bg-white text-ink shadow-[0_10px_20px_-8px_rgb(0_0_0/0.6)] transition-transform duration-[400ms] ease-spring group-hover/tip:scale-[1.16]">
                  {/* Własne kategorie nie mają jeszcze ikon (etap 7), a kilka
                      takich samych metek obok siebie nic by nie mówiło. */}
                  {Icon === FALLBACK_ICON ? (
                    <span aria-hidden className="text-[17px] font-semibold uppercase">
                      {label.charAt(0)}
                    </span>
                  ) : (
                    <Icon aria-hidden className="size-[18px]" />
                  )}
                </span>
                <Tip>
                  {label}
                  {"\n"}
                  {money(total)}
                </Tip>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
