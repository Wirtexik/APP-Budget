import { findView } from "@/lib/navigation";

/** Do czasu wczytania zdanie z opisu widoku, żeby nagłówek nie zmieniał wysokości. */
export default function PlannedLoading() {
  return findView("kalendarz")?.description;
}
