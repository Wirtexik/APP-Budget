import { cva } from "class-variance-authority";

/** Wygląd przycisku wersji 2.0 – klasa, więc działa dla <button> i <Link>. */
export const glassButton = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition duration-300 ease-spring select-none hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-4",
  {
    variants: {
      tone: {
        dark: "bg-ink text-white shadow-[0_14px_26px_-14px_rgb(0_0_0/0.8)]",
        light:
          "bg-white/50 text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.5)] hover:bg-white/70",
        /** Drugorzędny przycisk w oknie, na jednolitym tle. */
        quiet: "bg-ink/7 text-ink hover:bg-ink/12",
        /** Na ciemnej karcie. */
        white: "bg-white text-ink",
        outline:
          "text-white shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.5)] hover:bg-white/10",
        danger: "bg-danger text-white shadow-[0_14px_26px_-14px_rgb(120_20_10/0.8)]",
      },
      size: {
        md: "h-11 px-[18px] text-[15px]",
        lg: "h-[52px] rounded-[18px] px-6 text-base",
      },
    },
    defaultVariants: { tone: "dark", size: "md" },
  }
);
