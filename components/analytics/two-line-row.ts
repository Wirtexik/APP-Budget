// Wiersz kategorii na telefonie: obok ikony nazwa z kwotą, a pod nimi słupki albo pasek
// i drobne liczby. Linie dzieli pusty element `before`, bo szerokości kwot są różne.
// Na komputerze ten sam wiersz jest siatką w jednej linii.

export const TWO_LINES =
  "@max-[600px]:relative @max-[600px]:flex @max-[600px]:min-h-[62px] @max-[600px]:flex-wrap @max-[600px]:content-center @max-[600px]:gap-x-2 @max-[600px]:gap-y-0 @max-[600px]:pr-0 @max-[600px]:pl-[50px] @max-[600px]:before:order-3 @max-[600px]:before:h-1 @max-[600px]:before:basis-full";

export const ROW_ICON = "@max-[600px]:absolute @max-[600px]:left-0";

/** Na dotyku długa nazwa zawija się zamiast ucinać. */
export const ROW_NAME =
  "truncate wrap-break-word touch:leading-snug touch:whitespace-normal @max-[600px]:order-1 @max-[600px]:flex-1";

export const ROW_AMOUNT =
  "text-right whitespace-nowrap tabular-nums @max-[600px]:order-2 @max-[600px]:self-start @max-[600px]:leading-snug @max-[600px]:font-semibold";

export const SECOND_LINE = "@max-[600px]:order-4";
