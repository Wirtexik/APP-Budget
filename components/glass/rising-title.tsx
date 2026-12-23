import type { CSSProperties } from "react";

/** Tytuł, którego słowa pojawiają się jedno po drugim. */
export function RisingTitle({ children }: { children: string }) {
  return (
    <h1 className="text-[clamp(27px,3.5cqi,42px)] leading-[1.08] font-semibold tracking-[-0.03em]">
      {children.split(" ").map((word, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span className="word" style={{ "--i": i } as CSSProperties}>
            {word}
          </span>
        </span>
      ))}
    </h1>
  );
}
