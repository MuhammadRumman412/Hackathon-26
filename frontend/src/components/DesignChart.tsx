import { useId, useState } from "react";
import type { ParetoPoint } from "../api/types";
import { designSummary } from "../lib/design";
import { formatPkr } from "../lib/format";

const W = 720;
const H = 380;
const PAD = { left: 78, right: 20, top: 24, bottom: 52 };

interface Props {
  designs: ParetoPoint[];
  frontier: ParetoPoint[];
  tariff: number;
  budget: number;
  chosenKey: string;
  typicalKwh: number;
}

/** Every simulated design: what it costs against the monthly bill it leads to. */
export function DesignChart({ designs, frontier, tariff, budget, chosenKey, typicalKwh }: Props) {
  const titleId = useId();
  const [active, setActive] = useState<ParetoPoint | null>(null);
  // Designs with solar earn back exported units, so their bill is less than grid units × price.
  const bill = (p: ParetoPoint) => (p.annual_bill_pkr_ASSUMPTION ?? p.annual_kwh_SIMULATED * tariff) / 12;
  const typical = (typicalKwh * tariff) / 12;

  const costs = designs.map((d) => d.incremental_cost_pkr_ASSUMPTION);
  const bills = [...designs.map(bill), typical];
  const xMax = niceCeil(Math.max(...costs, Math.min(budget, Math.max(...costs) * 1.15)));
  const [yMin, yMax] = yRange(Math.min(...bills), Math.max(...bills));
  const x = (v: number) => PAD.left + (v / xMax) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - ((v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const chosen = designs.find((d) => d.design_key === chosenKey);
  const shown = active ?? chosen ?? null;
  const frontierKeys = new Set(frontier.map((p) => p.design_key));

  return (
    <figure aria-labelledby={titleId}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-manipulation" role="group">
        {/* Budget zone */}
        <rect
          x={x(0)}
          y={PAD.top}
          width={Math.max(0, x(Math.min(budget, xMax)) - x(0))}
          height={H - PAD.top - PAD.bottom}
          className="fill-shade-soft"
          opacity={0.55}
        />
        <text x={x(Math.min(budget, xMax)) - 8} y={PAD.top + 18} textAnchor="end" className="fill-shade text-[13px] font-semibold">
          Within your budget
        </text>

        {/* Axes and grid */}
        {ticks(yMin, yMax, 4).map((t) => (
          <g key={`y${t}`}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
            <text x={PAD.left - 10} y={y(t) + 4} textAnchor="end" className="fill-ink-soft text-[12px] tabular">
              {formatPkr(t)}
            </text>
          </g>
        ))}
        {ticks(0, xMax, 5).map((t) => (
          <text key={`x${t}`} x={x(t)} y={H - PAD.bottom + 20} textAnchor="middle" className="fill-ink-soft text-[12px] tabular">
            {t === 0 ? "Rs 0" : formatPkr(t)}
          </text>
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} className="stroke-ink" strokeWidth={1.5} />
        <text x={(PAD.left + W - PAD.right) / 2} y={H - 8} textAnchor="middle" className="fill-ink-soft text-[13px]">
          Upgrade cost
        </text>
        <text
          transform={`translate(16 ${(PAD.top + H - PAD.bottom) / 2}) rotate(-90)`}
          textAnchor="middle"
          className="fill-ink-soft text-[13px]"
        >
          Monthly bill
        </text>

        {/* Typical house */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(typical)}
          y2={y(typical)}
          className="stroke-ink"
          strokeWidth={1.5}
          strokeDasharray="6 5"
        />
        <text x={W - PAD.right - 4} y={y(typical) - 8} textAnchor="end" className="fill-ink text-[13px] font-semibold">
          Typical house
        </text>

        {/* Every design */}
        {designs.map((d) => (
          <circle
            key={d.design_key}
            cx={x(d.incremental_cost_pkr_ASSUMPTION)}
            cy={y(bill(d))}
            r={5}
            className={frontierKeys.has(d.design_key) ? "fill-shade" : "fill-ink-soft"}
            opacity={frontierKeys.has(d.design_key) ? 0.9 : 0.28}
            onPointerEnter={() => setActive(d)}
            onPointerLeave={() => setActive(null)}
          />
        ))}

        {/* Best bill for each extra rupee */}
        <polyline
          points={frontier.map((p) => `${x(p.incremental_cost_pkr_ASSUMPTION)},${y(bill(p))}`).join(" ")}
          fill="none"
          className="stroke-shade"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {frontier.map((p) => (
          <circle
            key={p.design_key}
            cx={x(p.incremental_cost_pkr_ASSUMPTION)}
            cy={y(bill(p))}
            r={7}
            tabIndex={0}
            role="img"
            aria-label={`${designSummary(p.design_key)}: costs ${formatPkr(p.incremental_cost_pkr_ASSUMPTION)}, bill ${formatPkr(bill(p))} a month`}
            className="cursor-pointer fill-shade stroke-paper outline-none focus-visible:stroke-ink"
            strokeWidth={2}
            onPointerEnter={() => setActive(p)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(p)}
            onBlur={() => setActive(null)}
          />
        ))}

        {chosen && (
          <g pointerEvents="none">
            <circle cx={x(chosen.incremental_cost_pkr_ASSUMPTION)} cy={y(bill(chosen))} r={11} className="fill-sun stroke-ink" strokeWidth={2.5} />
            <text
              x={x(chosen.incremental_cost_pkr_ASSUMPTION) + (x(chosen.incremental_cost_pkr_ASSUMPTION) > W * 0.7 ? -18 : 18)}
              y={y(bill(chosen)) + 5}
              textAnchor={x(chosen.incremental_cost_pkr_ASSUMPTION) > W * 0.7 ? "end" : "start"}
              className="fill-ink text-[14px] font-bold"
            >
              Your plan
            </text>
          </g>
        )}
      </svg>
      <figcaption id={titleId} className="mt-3 min-h-12 text-sm text-ink-soft" aria-live="polite">
        {shown ? (
          <>
            <span className="font-semibold text-ink">
              {shown === chosen && !active ? "Your plan: " : ""}
              {designSummary(shown.design_key)}.
            </span>{" "}
            Costs {formatPkr(shown.incremental_cost_pkr_ASSUMPTION)}, bill {formatPkr(bill(shown))} a month.
          </>
        ) : (
          "Point at a dot to see that design."
        )}
      </figcaption>
    </figure>
  );
}

/** Round a value up/down to a readable axis end (1, 2, 2.5, 5 × 10^n). */
function niceStep(range: number) {
  const pow = 10 ** Math.floor(Math.log10(range));
  const unit = range / pow;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * pow;
}
function niceCeil(v: number) {
  const step = niceStep(v) / 4;
  return Math.ceil(v / step) * step || 1;
}
/** Bill axis with a little room above and below; never below Rs 0 unless a bill is (solar exports can do that). */
function yRange(min: number, max: number): [number, number] {
  const span = max - min || Math.abs(max) || 1;
  const step = niceStep(span / 4);
  const lo = Math.floor((min - span * 0.06) / step) * step;
  return [min >= 0 ? Math.max(0, lo) : lo, Math.ceil((max + span * 0.04) / step) * step];
}
function ticks(min: number, max: number, count: number) {
  const step = niceStep((max - min) / count);
  const out: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) out.push(t);
  return out;
}
