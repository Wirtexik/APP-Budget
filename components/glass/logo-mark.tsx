/** Znak aplikacji (kolor = `currentColor`). Ten sam kształt mają ikony z design/ikony/. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path
        d="M16 4a12 12 0 1 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <circle cx="24.6" cy="7.4" r="3.4" fill="currentColor" />
    </svg>
  );
}
