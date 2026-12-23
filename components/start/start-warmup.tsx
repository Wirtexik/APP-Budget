import { LogoMark } from "@/components/glass/logo-mark";

/**
 * Niewidoczna próba zasłony startowej, na ekranie logowania. Przeglądarka
 * przygotowuje efekty graficzne przy pierwszym rysowaniu (do 0,2 s przestoju);
 * dzięki temu dzieje się to podczas wpisywania hasła, a nie w animacji.
 * Przezroczystość 1%, bo elementów z `opacity: 0` przeglądarka nie rysuje.
 */
export function StartWarmup() {
  return (
    <div
      aria-hidden
      className="night pointer-events-none fixed inset-0 grid place-items-center text-white opacity-[0.01] will-change-[opacity]"
    >
      <span className="will-change-transform">
        <LogoMark className="size-16" />
      </span>
      <b className="text-[19px] font-medium will-change-[opacity,transform]">Budżet</b>
    </div>
  );
}
