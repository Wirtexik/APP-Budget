import type { CSSProperties } from "react";

/** Słowa, które pojawiają się jedno po drugim; `from` to numer pierwszego. */
export function RisingWords({ children, from = 0 }: { children: string; from?: number }) {
  return children.split(" ").map((word, i) => (
    <span key={i}>
      {i > 0 && " "}
      <span className="word" style={{ "--i": from + i } as CSSProperties}>
        {word}
      </span>
    </span>
  ));
}

export function RisingTitle({ children }: { children: string }) {
  return (
    <h1 className="text-[clamp(27px,3.5cqi,42px)] leading-[1.08] font-semibold tracking-[-0.03em]">
      <RisingWords>{children}</RisingWords>
    </h1>
  );
}
