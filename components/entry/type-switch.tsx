import { Segmented } from "@/components/glass/segmented";
import { TYPE_LABEL, type CategoryType } from "@/lib/budget";

const TYPES: { value: CategoryType; label: string }[] = [
  { value: "wydatek", label: TYPE_LABEL.wydatek },
  { value: "przychod", label: TYPE_LABEL.przychod },
];

/** „Wydatek” albo „Przychód” w oknie wpisu i stałej płatności. */
export function TypeSwitch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CategoryType;
  onChange: (type: CategoryType) => void;
}) {
  return <Segmented solid label={label} options={TYPES} value={value} onChange={onChange} />;
}
