// The plan lives in the URL query so any plan can be shared or reopened.
import type { BehaviourKey, Facing, Mode, RecommendRequest, StationKey } from "../api/types";
import { BEHAVIOURS, FACINGS, STATIONS, WINDOW_SIZES, type WindowSize } from "./vocab";

export const BUDGET_MAX = 3_000_000;
export const BUDGET_STEP = 25_000;
export const BUDGET_DEFAULT = 500_000;

export interface PlanState {
  station: StationKey | null;
  mode: Mode | null;
  windows: WindowSize | null;
  facing: Facing | null;
  facingChosen: boolean; // true once the family picked a direction or "Don't know"
  behaviour: BehaviourKey | null;
  budget: number;
  tariff: number | null;
  cop: number | null;
  buyback: number | null;
  inverter: boolean;
  solar: boolean;
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.includes(value as T) ? (value as T) : null;
}

function positive(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function readPlan(q: URLSearchParams): PlanState {
  const facingRaw = q.get("facing");
  const budget = Number(q.get("budget"));
  return {
    station: oneOf(q.get("city"), STATIONS.map((s) => s.key)),
    mode: oneOf(q.get("mode"), ["new_build", "retrofit"] as const),
    windows: oneOf(q.get("windows"), WINDOW_SIZES.map((w) => w.key)),
    facing: oneOf(facingRaw, FACINGS.map((f) => f.key)),
    facingChosen: facingRaw === "unknown" || oneOf(facingRaw, FACINGS.map((f) => f.key)) !== null,
    behaviour: oneOf(q.get("ac"), BEHAVIOURS.map((b) => b.key)),
    budget:
      q.has("budget") && Number.isFinite(budget)
        ? Math.min(BUDGET_MAX, Math.max(0, Math.round(budget / BUDGET_STEP) * BUDGET_STEP))
        : BUDGET_DEFAULT,
    tariff: positive(q.get("tariff")),
    cop: positive(q.get("cop")),
    buyback: positive(q.get("buyback")),
    inverter: q.get("inverter") === "1",
    solar: q.get("solar") === "1",
  };
}

export function writePlan(p: PlanState): URLSearchParams {
  const q = new URLSearchParams();
  if (p.station) q.set("city", p.station);
  if (p.mode) q.set("mode", p.mode);
  if (p.mode === "retrofit" && p.windows) q.set("windows", p.windows);
  if (p.facingChosen) q.set("facing", p.facing ?? "unknown");
  if (p.behaviour) q.set("ac", p.behaviour);
  q.set("budget", String(p.budget));
  if (p.tariff !== null) q.set("tariff", String(p.tariff));
  if (p.cop !== null) q.set("cop", String(p.cop));
  if (p.buyback !== null) q.set("buyback", String(p.buyback));
  if (p.inverter) q.set("inverter", "1");
  if (p.solar) q.set("solar", "1");
  return q;
}

/** The first wizard step that still needs an answer, or null when the plan is complete. */
export function firstMissingStep(p: PlanState): number | null {
  if (!p.station) return 0;
  if (!p.mode || (p.mode === "retrofit" && !p.windows)) return 1;
  if (!p.facingChosen || (p.mode === "retrofit" && !p.facing)) return 2;
  if (!p.behaviour) return 3;
  return null;
}

export function toRequest(p: PlanState): RecommendRequest | null {
  if (firstMissingStep(p) !== null || !p.station || !p.mode || !p.behaviour) return null;
  return {
    station: p.station,
    behaviour: p.behaviour,
    budget_pkr: p.budget,
    mode: p.mode,
    plot_facing: p.facing,
    current_wwr: p.mode === "retrofit" ? (WINDOW_SIZES.find((w) => w.key === p.windows)?.wwr ?? null) : null,
    include_ac_choice: p.inverter,
    include_pv: p.solar,
    tariff_pkr_per_kwh: p.tariff,
    buyback_pkr_per_kwh: p.buyback,
    cop_cool: p.cop,
  };
}

/** Plan query for a request the agent produced, so chat results open on /results. */
export function requestToQuery(r: RecommendRequest): URLSearchParams {
  const windows = WINDOW_SIZES.find((w) => w.wwr === r.current_wwr)?.key ?? null;
  return writePlan({
    station: r.station,
    mode: r.mode,
    windows,
    facing: r.plot_facing,
    facingChosen: true,
    behaviour: r.behaviour,
    budget: r.budget_pkr,
    tariff: r.tariff_pkr_per_kwh,
    cop: r.cop_cool,
    buyback: r.buyback_pkr_per_kwh,
    inverter: r.include_ac_choice,
    solar: r.include_pv,
  });
}
