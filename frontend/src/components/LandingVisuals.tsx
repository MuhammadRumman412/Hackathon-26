// Picture-first pieces of the landing page. Every shape is drawn from real data: the solar formula,
// the 96-design catalogue, and the live API's city plans and design costs.
import { Link } from "react-router-dom";
import type { Facing, ParetoPoint, RecommendResponse, StationKey } from "../api/types";
import { formatPct, formatPkr } from "../lib/format";
import { requestToQuery } from "../lib/plan";
import { FACINGS, cityName, station } from "../lib/vocab";
import { solarPosition } from "./house3d/sun";

/** One tile per city: a ring for the share of electricity saved, and the two monthly bills. */
export function CityTiles({ plans }: { plans: RecommendResponse[] }) {
  const bills = plans.map((p) => ({
    plan: p,
    typical: (p.reference.annual_kwh_SIMULATED * p.inputs.tariff_pkr_per_kwh) / 12,
    best: p.recommended.annual_bill_pkr_ASSUMPTION / 12,
  }));
  const max = Math.max(...bills.map((b) => b.typical));
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {bills.map(({ plan, typical, best }) => {
        const key = plan.inputs.station as StationKey;
        const pct = plan.recommended.saving_pct_SIMULATED;
        return (
          <li key={key} className="flex flex-col rounded-2xl border border-line bg-paper/80 p-6 backdrop-blur-sm">
            <div className="flex items-center gap-5">
              <Ring pct={pct} />
              <div>
                <p className="text-2xl font-bold [font-variation-settings:'wdth'_118]">{cityName(key)}</p>
                <p className="text-sm text-ink-soft">less electricity</p>
              </div>
            </div>
            <div className="mt-6 space-y-2" aria-hidden="true">
              <BillBar share={typical / max} className="bg-line" label="Typical" value={typical} />
              <BillBar share={best / max} className="bg-shade" label="Best plan" value={best} strong />
            </div>
            <p className="sr-only">
              {cityName(key)}: {formatPct(pct)} less electricity. Typical house {formatPkr(typical)} a month, best plan{" "}
              {formatPkr(best)} a month.
            </p>
            <Link
              to={`/results?${requestToQuery(plan.inputs)}`}
              className="mt-5 self-start text-sm font-semibold text-shade underline underline-offset-4"
            >
              Open the {cityName(key)} plan
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 40;
  const length = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0" aria-hidden="true">
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-line" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${(length * pct) / 100} ${length}`}
        transform="rotate(-90 50 50)"
        className="stroke-shade"
      />
      <text x="50" y="57" textAnchor="middle" className="figure fill-ink text-[22px]">
        {Math.round(pct)}%
      </text>
    </svg>
  );
}

function BillBar({ share, className, label, value, strong }: { share: number; className: string; label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-ink-soft">{label}</span>
        <span className={`tabular ${strong ? "font-semibold" : "text-ink-soft"}`}>{formatPkr(value)} a month</span>
      </div>
      <div className={`mt-1 h-2.5 rounded-full ${className}`} style={{ width: `${Math.max(share * 100, 3)}%` }} />
    </div>
  );
}

const SUN_HOURS = Array.from({ length: 16 }, (_, i) => i + 5); // 5 am to 8 pm

/** The sun's height, hour by hour, on 21 June in Lahore: what the model feeds on for every hour of the year. */
export function SunDay() {
  const lat = station("LHR").lat;
  const heights = SUN_HOURS.map((h) => Math.max(0, (solarPosition(lat, 172, h).altitude * 180) / Math.PI));
  const peak = Math.max(...heights);
  return (
    <svg viewBox="0 0 320 170" className="h-auto w-full" role="img" aria-label="Bars showing the sun rising and setting over 21 June in Lahore">
      <defs>
        <linearGradient id="sunbar" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.25" />
          <stop offset="1" stopColor="var(--color-sun)" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="noonglow">
          <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="20" r="70" fill="url(#noonglow)" />
      {heights.map((deg, i) => {
        const h = (deg / peak) * 118;
        return <rect key={i} x={10 + i * 19.5} y={140 - h} width="13" height={h} rx="3" fill="url(#sunbar)" />;
      })}
      <line x1="4" x2="316" y1="141" y2="141" className="stroke-line" strokeWidth="1.5" />
      {[6, 12, 18].map((h) => (
        <text key={h} x={10 + (h - 5) * 19.5 + 6.5} y="160" textAnchor="middle" className="fill-ink-soft text-[11px]">
          {h === 12 ? "noon" : h < 12 ? `${h} am` : `${h - 12} pm`}
        </text>
      ))}
    </svg>
  );
}

const WWR = [15, 25, 40];
const INSULATION = [0, 50];
const OVERHANG = [0, 75];

/** All 96 houses in the catalogue: 8 directions (rows) x 3 window sizes x insulation x overhangs. */
export function DesignGrid({ chosenKey }: { chosenKey?: string }) {
  const cell = 26;
  const left = 30;
  const columns = WWR.flatMap((w) => INSULATION.flatMap((ins) => OVERHANG.map((oh) => ({ w, ins, oh }))));
  return (
    <svg
      viewBox={`0 0 ${left + columns.length * cell} ${FACINGS.length * cell}`}
      className="h-auto w-full"
      role="img"
      aria-label="A grid of 96 small house drawings, one for every design the model tests"
    >
      <defs>
        <radialGradient id="pickglow">
          <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.6" />
          <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {FACINGS.map((f, row) => (
        <g key={f.key}>
          <text x="0" y={row * cell + 17} className="fill-ink-soft text-[10px] font-semibold">
            {f.key}
          </text>
          {columns.map(({ w, ins, oh }, col) => {
            const key = `${f.key}-${w}-${ins}-${oh}`;
            return (
              <HouseGlyph
                key={key}
                x={left + col * cell}
                y={row * cell}
                facing={f.key}
                wwr={w}
                insulated={ins > 0}
                overhang={oh > 0}
                chosen={key === chosenKey}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}

const FACING_TURN: Record<Facing, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

function HouseGlyph(props: { x: number; y: number; facing: Facing; wwr: number; insulated: boolean; overhang: boolean; chosen: boolean }) {
  const { x, y, facing, wwr, insulated, overhang, chosen } = props;
  const pane = 3 + (wwr / 40) * 9;
  return (
    <g transform={`translate(${x} ${y})`}>
      {chosen && <circle cx="12" cy="12" r="18" fill="url(#pickglow)" />}
      <rect x="4" y="9" width="16" height="12" rx="1" className={chosen ? "fill-sun/25 stroke-sun" : "fill-paper stroke-line"} strokeWidth="1.2" />
      <rect x="3" y="6.5" width="18" height="2.5" rx="0.5" className={insulated ? "fill-sun/80" : "fill-ink-soft/50"} />
      <rect x={12 - pane / 2} y="13" width={pane} height="3.5" rx="0.5" className="fill-shade" />
      {overhang && <rect x={12 - pane / 2 - 1.5} y="11.4" width={pane + 3} height="1.2" className="fill-ink" />}
      {/* Which way the front faces, as a compass tick above the roof. */}
      <g transform={`rotate(${FACING_TURN[facing]} 12 3)`}>
        <line x1="12" y1="3" x2="12" y2="0.5" className={chosen ? "stroke-sun" : "stroke-ink-soft/70"} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Every design's cost against the monthly bill it leads to; the chosen one glows. */
export function FitScatter({ designs, tariff, budget, chosenKey }: { designs: ParetoPoint[]; tariff: number; budget: number; chosenKey: string }) {
  const W = 320;
  const H = 200;
  const pad = { l: 14, r: 10, t: 14, b: 26 };
  const bill = (p: ParetoPoint) => (p.annual_kwh_SIMULATED * tariff) / 12;
  const costs = designs.map((d) => d.incremental_cost_pkr_ASSUMPTION);
  const bills = designs.map(bill);
  const xMax = Math.max(...costs) * 1.05;
  const [yMin, yMax] = [Math.min(...bills) * 0.95, Math.max(...bills) * 1.03];
  const x = (v: number) => pad.l + (v / xMax) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - ((v - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);
  const chosen = designs.find((d) => d.design_key === chosenKey);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Scatter of all 96 designs by cost and monthly bill, with the best one inside the budget highlighted">
      <defs>
        <radialGradient id="fitglow">
          <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.7" />
          <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={pad.l} y={pad.t} width={Math.max(0, x(Math.min(budget, xMax)) - pad.l)} height={H - pad.t - pad.b} rx="6" className="fill-shade-soft/70" />
      <text x={x(Math.min(budget, xMax)) - 6} y={pad.t + 14} textAnchor="end" className="fill-shade text-[11px] font-semibold">
        your budget
      </text>
      {designs.map((d) => (
        <circle key={d.design_key} cx={x(d.incremental_cost_pkr_ASSUMPTION)} cy={y(bill(d))} r="3.2" className="fill-ink-soft/60" />
      ))}
      {chosen && (
        <g>
          <circle cx={x(chosen.incremental_cost_pkr_ASSUMPTION)} cy={y(bill(chosen))} r="22" fill="url(#fitglow)" />
          <circle cx={x(chosen.incremental_cost_pkr_ASSUMPTION)} cy={y(bill(chosen))} r="6.5" className="fill-sun stroke-plaster" strokeWidth="2" />
        </g>
      )}
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="stroke-line" strokeWidth="1.5" />
      <text x={pad.l} y={H - 8} className="fill-ink-soft text-[11px]">
        cheaper
      </text>
      <text x={W - pad.r} y={H - 8} textAnchor="end" className="fill-ink-soft text-[11px]">
        costs more
      </text>
    </svg>
  );
}
