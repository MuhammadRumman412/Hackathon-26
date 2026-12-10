// Types for contracts/API_V2.md. Keep in step with that file: only add fields.

export type StationKey = "ISB" | "LHR" | "KHI";
export type BehaviourKey = "B0" | "B1" | "B2" | "B3";
export type Mode = "new_build" | "retrofit";
export type Facing = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
export type Confidence = "high" | "medium" | "lower";

export interface Meta {
  api_version: string;
  stations: { key: StationKey; name: string; lat: number; lon: number }[];
  behaviours: { key: BehaviourKey; name: string; name_ur: string | null }[];
  options: { key: string; group: string; name: string; name_ur: string | null }[];
  defaults: {
    tariff_pkr_per_kwh_ASSUMPTION: number;
    buyback_pkr_per_kwh_ASSUMPTION: number;
    cop_cool_ASSUMPTION: number;
    tariff_escalation_pct_ASSUMPTION: number;
    discount_rate_pct_ASSUMPTION: number;
  };
  price_provenance: Record<string, string>;
  disclaimer: string;
}

export interface RecommendRequest {
  station: StationKey;
  behaviour: BehaviourKey;
  budget_pkr: number;
  mode: Mode;
  plot_facing: Facing | null;
  current_wwr: number | null;
  include_ac_choice: boolean;
  include_pv: boolean;
  tariff_pkr_per_kwh: number | null;
  buyback_pkr_per_kwh: number | null;
  cop_cool: number | null;
  tariff_escalation_pct?: number | null;
  discount_rate_pct?: number | null;
  method?: "cpsat" | "exhaustive" | "greedy" | "rules";
  objective?: "annual_net_cost" | "grid_kwh";
}

export interface SavingRange {
  p10: number;
  p50: number;
  p90: number;
}

export interface DesignCard {
  design_key: string;
  mode: Mode;
  options: {
    orientation: Facing;
    wwr: number;
    overhang: string;
    wall: string;
    roof: string;
    glazing: string;
  };
  option_names: string[];
  annual_kwh_SIMULATED: number;
  saving_pct_SIMULATED: number;
  saving_range_pct_SIMULATED: SavingRange | null;
  confidence: Confidence;
  saving_pct_eplus_BENCHMARK: number | null;
  incremental_cost_pkr_ASSUMPTION: number;
  spend_breakdown: { item: string; cost_pkr_ASSUMPTION: number }[] | null;
  payback_years_ASSUMPTION: number | null;
  npv_10y_pkr_ASSUMPTION: number | null;
  peak_cooling_kw_SIMULATED: number | null;
  suggested_ac_tons_SIMULATED: number | null;
  heat_resilience: {
    window: [number, number];
    hours_above_35c_SIMULATED: number;
    reference_hours_above_35c_SIMULATED: number;
    note: string;
  } | null;
  ac: { choice: "keep_existing" | "inverter_upgrade"; cop_ASSUMPTION: number; cost_pkr_ASSUMPTION: number } | null;
  pv: {
    kwp: number;
    cost_pkr_ASSUMPTION: number;
    self_use_kwh_SIMULATED: number;
    export_kwh_SIMULATED: number;
    note: string;
  } | null;
}

export interface RecommendResponse {
  api_version: string;
  inputs: RecommendRequest;
  recommended: DesignCard;
  alternatives: DesignCard[];
  reference: { design_key: string; annual_kwh_SIMULATED: number };
  conventional_rules_result: DesignCard | null;
  next_100k: { adds: string[]; extra_saving_pct_SIMULATED: number; extra_cost_pkr_ASSUMPTION: number } | null;
  disclaimer: string;
}

export interface ParetoResponse {
  api_version: string;
  points: { design_key: string; incremental_cost_pkr_ASSUMPTION: number; annual_kwh_SIMULATED: number }[];
}

export type NeedField = "station" | "behaviour" | "budget_pkr" | "plot_facing" | "current_wwr";

export interface ChatRequest {
  session_id: string | null;
  message: string;
  locale: "en" | "ur";
}

export interface ChatResponse {
  session_id: string;
  reply: string;
  tool_calls: { name: string; args: Record<string, unknown> }[];
  recommendation: RecommendResponse | null;
  needs: NeedField[];
  grounding_ok: boolean;
}
