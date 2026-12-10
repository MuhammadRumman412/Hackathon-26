import type { SavingRange } from "../api/types";
import { formatPct } from "../lib/format";

/** Low / typical / high simulated saving, drawn on a 0-100% track (negative savings pin to 0). */
export function RangeBar({ range }: { range: SavingRange }) {
  const pos = (v: number) => Math.min(100, Math.max(0, v));
  return (
    <figure className="space-y-2">
      <div className="relative h-3 rounded-full bg-shade-soft" aria-hidden="true">
        <div
          className="absolute inset-y-0 rounded-full bg-shade"
          style={{ left: `${pos(range.p10)}%`, width: `${Math.max(pos(range.p90) - pos(range.p10), 0.5)}%` }}
        />
        <div
          className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded-sm bg-ink"
          style={{ left: `${pos(range.p50)}%` }}
        />
      </div>
      <figcaption className="flex justify-between text-sm text-ink-soft">
        <span>Low {formatPct(range.p10)}</span>
        <span className="font-semibold text-ink">Typical {formatPct(range.p50)}</span>
        <span>High {formatPct(range.p90)}</span>
      </figcaption>
    </figure>
  );
}
