import { currentStart, endStart, play } from "@/components/start/start-store";

interface ShellParts {
  root: HTMLElement;
  /** Logo w menu; na telefonie menu jest ukryte, wtedy koło rusza z rogu. */
  logo: HTMLElement | null;
  side: HTMLElement | null;
}

/** Czas od ruszenia logo do początku koła i do wejścia kart. */
const CIRCLE_AT = 600;
const CONTENT_AT = 950;

// Druga połowa animacji startowej, wołana przez powłokę po zamontowaniu.
// Zwraca sprzątanie; bez trwającego startu nie robi nic.
export function revealShell({ root, logo, side }: ShellParts): (() => void) | undefined {
  const start = currentStart();
  if (!start) return;

  let cancelled = false;
  let contentTimer = 0;
  // Aplikacja leży nad zasłoną, ale koło o promieniu 0 całą ją ukrywa.
  root.dataset.start = "waiting";
  root.style.zIndex = "50";
  root.style.clipPath = "circle(0px at 0px 0px)";

  const clear = () => {
    delete root.dataset.start;
    root.style.zIndex = "";
    root.style.clipPath = "";
  };

  void start.held.then(() => {
    if (cancelled) return;
    const flyX = document.querySelector('[data-start-logo="x"]');
    const flyY = document.querySelector('[data-start-logo="y"]');
    const name = document.querySelector("[data-start-name]");
    if (!flyX || !flyY || !name) return clear();

    const target = logo?.getBoundingClientRect();
    const visible = target !== undefined && target.width > 0;
    const x = visible ? target.left + target.width / 2 : 40;
    const y = visible ? target.top + target.height / 2 : 40;
    const now = flyY.getBoundingClientRect();
    const dx = x - now.left - now.width / 2;
    const dy = y - now.top - now.height / 2;
    const { innerWidth: w, innerHeight: h } = window;
    const radius = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 20;
    const at = `at ${x}px ${y}px`;

    play(name, [{ opacity: 1 }, { opacity: 0, transform: "translateY(8px)" }], { duration: 220 });
    play(flyX, [{ transform: "none" }, { transform: `translateX(${dx}px)` }], {
      duration: 720,
      easing: "cubic-bezier(.65,0,.25,1)",
    });
    play(flyY, [{ transform: "none" }, { transform: `translateY(${dy}px) scale(.44)` }], {
      duration: 720,
      easing: "cubic-bezier(.3,0,.7,1)",
    });

    if (side && visible) {
      play(
        side,
        [
          { clipPath: `inset(0 0 ${side.offsetHeight - 76}px 0 round 28px)` },
          { clipPath: "inset(0 0 0 0 round 28px)" },
        ],
        { duration: 1100, delay: CIRCLE_AT + 380, easing: "cubic-bezier(.5,0,.15,1)" }
        // Przycięcie chowałoby okrągły przycisk zwijania, który wystaje z menu.
      ).onfinish = (e) => (e.target as Animation).cancel();
      // Pigułka i przycisk zwijania dopiero, gdy menu do nich dorośnie.
      side.querySelectorAll<HTMLElement>("[data-nav-late]").forEach((item) => {
        const delay = CIRCLE_AT + Number(item.dataset.navLate);
        play(item, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay });
      });
      side.querySelectorAll("[data-nav-item]").forEach((item, i) => {
        play(
          item,
          [
            { opacity: 0, transform: "translateY(-10px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 480, delay: CIRCLE_AT + 580 + i * 62, easing: "cubic-bezier(.2,.8,.2,1)" }
        );
      });
    }

    const circle = play(
      root,
      [
        { clipPath: `circle(0px ${at})` },
        { clipPath: `circle(26px ${at})`, offset: 0.16, easing: "cubic-bezier(.7,0,.22,1)" },
        { clipPath: `circle(${radius}px ${at})` },
      ],
      { duration: 1350, delay: CIRCLE_AT }
    );
    contentTimer = window.setTimeout(
      () => delete root.dataset.start,
      currentStart()?.skipped ? 0 : CONTENT_AT
    );

    const last = side && visible ? side.querySelectorAll("[data-nav-item]").length * 62 + 1100 : 0;
    circle.finished
      .then(() => {
        if (cancelled) return;
        // Ostatnie pozycje menu mogą jeszcze wchodzić, gdy koło już skończyło.
        // Zasłona znika dopiero w `endStart`, więc do tego czasu aplikacja musi
        // zostać nad nią – inaczej ekran na pół sekundy robi się czarny.
        const rest = currentStart()?.skipped ? 0 : Math.max(0, last - 1350);
        window.setTimeout(() => {
          clear();
          endStart();
        }, rest);
      })
      // Anulowana animacja (np. `endStart` po czasie) – tylko odsłaniamy aplikację.
      .catch(clear);
  });

  return () => {
    cancelled = true;
    window.clearTimeout(contentTimer);
    clear();
  };
}
