export type LabelKind = "SIMULATED" | "ASSUMPTION" | "BENCHMARK";

const STYLES: Record<LabelKind, { className: string; title: string }> = {
  SIMULATED: {
    className: "bg-shade-soft text-shade",
    title: "Simulated with an energy model for a reference house, not a measured bill.",
  },
  ASSUMPTION: {
    className: "bg-sun-soft text-ink",
    title: "Based on an assumed price or rate until confirmed by a supplier quote.",
  },
  BENCHMARK: {
    className: "bg-bench-soft text-bench",
    title: "EnergyPlus simulation benchmark, not validation against real bills.",
  },
};

/** Badge shown next to every number so people know where it came from. */
export function Label({ kind }: { kind: LabelKind }) {
  const style = STYLES[kind];
  return (
    <span
      title={style.title}
      className={`inline-block rounded-sm px-1.5 py-px align-middle text-[0.68rem] font-semibold tracking-wide ${style.className}`}
    >
      {kind.charAt(0) + kind.slice(1).toLowerCase()}
    </span>
  );
}
